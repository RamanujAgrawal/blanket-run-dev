import {
  CognitoIdentityProviderClient,
  GlobalSignOutCommand,
  InitiateAuthCommand,
  RespondToAuthChallengeCommand,
} from "@aws-sdk/client-cognito-identity-provider";

const TOKEN_STORAGE_KEY = "blanketRunToken";
const ACCESS_TOKEN_STORAGE_KEY = "blanketRunAccessToken";

let cachedClient = null;
let cachedRegion = null;

function getCognitoConfig() {
  const userPoolId = import.meta.env.VITE_COGNITO_USER_POOL_ID || "";
  const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID || "";
  const region =
    import.meta.env.VITE_COGNITO_REGION ||
    (userPoolId.includes("_") ? userPoolId.split("_")[0] : "");

  if (!clientId || !region) {
    throw new Error(
      "Cognito configuration missing. Set VITE_COGNITO_REGION, VITE_COGNITO_USER_POOL_ID, and VITE_COGNITO_CLIENT_ID."
    );
  }
  return { region, clientId };
}

function getClient(region) {
  if (!cachedClient || cachedRegion !== region) {
    cachedClient = new CognitoIdentityProviderClient({ region });
    cachedRegion = region;
  }
  return cachedClient;
}

function storeTokens(authResult) {
  const idToken = authResult?.IdToken;
  if (!idToken) {
    throw new Error("Cognito did not return an ID token.");
  }
  window.localStorage.setItem(TOKEN_STORAGE_KEY, idToken);
  if (authResult?.AccessToken) {
    window.localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, authResult.AccessToken);
  }
  return idToken;
}

export function getToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export async function initiateEmailOtp(email) {
  const { region, clientId } = getCognitoConfig();
  const client = getClient(region);
  const trimmedEmail = email.trim();

  let resp = await client.send(
    new InitiateAuthCommand({
      AuthFlow: "USER_AUTH",
      ClientId: clientId,
      AuthParameters: {
        USERNAME: trimmedEmail,
        PREFERRED_CHALLENGE: "EMAIL_OTP",
      },
    })
  );

  if (resp.AuthenticationResult?.IdToken) {
    const token = storeTokens(resp.AuthenticationResult);
    return { status: "SUCCESS", token };
  }

  if (resp.ChallengeName === "SELECT_CHALLENGE") {
    const available = resp.AvailableChallenges || [];
    if (available.length > 0 && !available.includes("EMAIL_OTP")) {
      throw new Error(
        "Email OTP is not enabled for this Cognito account or app client."
      );
    }
    resp = await client.send(
      new RespondToAuthChallengeCommand({
        ClientId: clientId,
        ChallengeName: "SELECT_CHALLENGE",
        Session: resp.Session,
        ChallengeResponses: {
          USERNAME: resp.ChallengeParameters?.USERNAME || trimmedEmail,
          ANSWER: "EMAIL_OTP",
        },
      })
    );
  }

  if (resp.ChallengeName === "EMAIL_OTP") {
    return {
      status: "EMAIL_OTP",
      session: resp.Session,
      username: resp.ChallengeParameters?.USERNAME || trimmedEmail,
      destination:
        resp.ChallengeParameters?.CODE_DELIVERY_DESTINATION || trimmedEmail,
    };
  }

  throw new Error(
    resp.ChallengeName
      ? `Unsupported Cognito challenge: ${resp.ChallengeName}`
      : "Unable to initiate Email OTP sign-in."
  );
}

export async function confirmEmailOtp(session, username, code) {
  const { region, clientId } = getCognitoConfig();
  const client = getClient(region);

  const resp = await client.send(
    new RespondToAuthChallengeCommand({
      ClientId: clientId,
      ChallengeName: "EMAIL_OTP",
      Session: session,
      ChallengeResponses: {
        USERNAME: username,
        EMAIL_OTP_CODE: code.trim(),
      },
    })
  );

  if (resp.AuthenticationResult?.IdToken) {
    const token = storeTokens(resp.AuthenticationResult);
    return { status: "SUCCESS", token };
  }

  if (resp.ChallengeName === "EMAIL_OTP") {
    return {
      status: "EMAIL_OTP",
      session: resp.Session,
      username,
      destination: resp.ChallengeParameters?.CODE_DELIVERY_DESTINATION || username,
    };
  }

  throw new Error(
    resp.ChallengeName
      ? `Unexpected verification step: ${resp.ChallengeName}`
      : "Verification did not complete. Please request a new code."
  );
}

async function handlePasswordChallengeResponse(client, clientId, resp, email, password) {
  if (resp.AuthenticationResult?.IdToken) {
    const token = storeTokens(resp.AuthenticationResult);
    return { status: "SUCCESS", token };
  }

  if (resp.ChallengeName === "SELECT_CHALLENGE") {
    const nextResp = await client.send(
      new RespondToAuthChallengeCommand({
        ClientId: clientId,
        ChallengeName: "SELECT_CHALLENGE",
        Session: resp.Session,
        ChallengeResponses: {
          USERNAME: resp.ChallengeParameters?.USERNAME || email,
          ANSWER: "PASSWORD",
        },
      })
    );
    return handlePasswordChallengeResponse(client, clientId, nextResp, email, password);
  }

  if (resp.ChallengeName === "PASSWORD") {
    const nextResp = await client.send(
      new RespondToAuthChallengeCommand({
        ClientId: clientId,
        ChallengeName: "PASSWORD",
        Session: resp.Session,
        ChallengeResponses: {
          USERNAME: resp.ChallengeParameters?.USERNAME || email,
          PASSWORD: password,
        },
      })
    );
    return handlePasswordChallengeResponse(client, clientId, nextResp, email, password);
  }

  if (resp.ChallengeName === "NEW_PASSWORD_REQUIRED") {
    return {
      status: "NEW_PASSWORD_REQUIRED",
      session: resp.Session,
      username: resp.ChallengeParameters?.USER_ID_FOR_SRP || email,
    };
  }

  throw new Error(
    resp.ChallengeName
      ? `Unsupported Cognito challenge: ${resp.ChallengeName}`
      : "Password sign-in did not complete."
  );
}

export async function signIn(email, password) {
  const { region, clientId } = getCognitoConfig();
  const client = getClient(region);
  const trimmedEmail = email.trim();

  try {
    const resp = await client.send(
      new InitiateAuthCommand({
        AuthFlow: "USER_AUTH",
        ClientId: clientId,
        AuthParameters: {
          USERNAME: trimmedEmail,
          PASSWORD: password,
          PREFERRED_CHALLENGE: "PASSWORD",
        },
      })
    );
    return await handlePasswordChallengeResponse(
      client,
      clientId,
      resp,
      trimmedEmail,
      password
    );
  } catch (err) {
    if (err?.name === "InvalidParameterException") {
      const fallbackResp = await client.send(
        new InitiateAuthCommand({
          AuthFlow: "USER_PASSWORD_AUTH",
          ClientId: clientId,
          AuthParameters: {
            USERNAME: trimmedEmail,
            PASSWORD: password,
          },
        })
      );
      return await handlePasswordChallengeResponse(
        client,
        clientId,
        fallbackResp,
        trimmedEmail,
        password
      );
    }
    throw err;
  }
}

export async function completeNewPassword(pendingChallenge, newPassword) {
  if (!pendingChallenge?.session || !pendingChallenge?.username) {
    throw new Error("Missing Cognito session for password update.");
  }
  const { region, clientId } = getCognitoConfig();
  const client = getClient(region);

  const resp = await client.send(
    new RespondToAuthChallengeCommand({
      ClientId: clientId,
      ChallengeName: "NEW_PASSWORD_REQUIRED",
      Session: pendingChallenge.session,
      ChallengeResponses: {
        USERNAME: pendingChallenge.username,
        NEW_PASSWORD: newPassword,
      },
    })
  );

  if (resp.AuthenticationResult?.IdToken) {
    const token = storeTokens(resp.AuthenticationResult);
    return { status: "SUCCESS", token };
  }

  throw new Error("Could not complete permanent password setup.");
}

export function signOut() {
  if (typeof window === "undefined") return;
  const accessToken = window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);

  if (accessToken) {
    try {
      const { region } = getCognitoConfig();
      const client = getClient(region);
      client.send(new GlobalSignOutCommand({ AccessToken: accessToken })).catch(() => {});
    } catch {
      // Local token cleared even if remote sign-out fails or config is missing.
    }
  }
}
