import {
  ChangePasswordCommand,
  CognitoIdentityProviderClient,
  ConfirmForgotPasswordCommand,
  ForgotPasswordCommand,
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
      resp,
      trimmedEmail,
      password
    );
  } catch (err) {
    if (err?.name === "InvalidParameterException") {
      const fallbackResp = await client.send(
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

export async function forgotPassword(email) {
  const { region, clientId } = getCognitoConfig();
  const client = getClient(region);
  const trimmedEmail = email.trim();

  const resp = await client.send(
    new ForgotPasswordCommand({
      ClientId: clientId,
      Username: trimmedEmail,
    })
  );

  return {
    destination: resp.CodeDeliveryDetails?.Destination || trimmedEmail,
  };
}

export async function confirmForgotPassword(email, code, newPassword) {
  const { region, clientId } = getCognitoConfig();
  const client = getClient(region);

  await client.send(
    new ConfirmForgotPasswordCommand({
      ClientId: clientId,
      Username: email.trim(),
      ConfirmationCode: code.trim(),
      Password: newPassword,
    })
  );

  return { status: "PASSWORD_RESET" };
}

export async function changePassword(oldPassword, newPassword) {
  if (typeof window === "undefined") {
    throw new Error("Cannot change password outside the browser.");
  }
  const accessToken = window.localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
  if (!accessToken) {
    throw new Error("Session expired or missing access token. Please log out and sign in again.");
  }

  const { region } = getCognitoConfig();
  const client = getClient(region);

  try {
    await client.send(
      new ChangePasswordCommand({
        AccessToken: accessToken,
        PreviousPassword: oldPassword,
        ProposedPassword: newPassword,
      })
    );
    return { status: "PASSWORD_CHANGED" };
  } catch (err) {
    if (err?.name === "NotAuthorizedException") {
      if (String(err?.message || "").toLowerCase().includes("expired")) {
        throw new Error("Your access token has expired. Please log out and sign in again.");
      }
      throw new Error("Current password is incorrect.");
    }
    if (err?.name === "InvalidPasswordException") {
      throw new Error("New password does not meet policy requirements.");
    }
    if (err?.name === "LimitExceededException") {
      throw new Error("Too many password change attempts. Please wait a moment and try again.");
    }
    throw err;
  }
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
