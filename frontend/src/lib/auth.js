import {
  AuthenticationDetails,
  CognitoUser,
  CognitoUserPool,
} from "amazon-cognito-identity-js";

const TOKEN_STORAGE_KEY = "blanketRunToken";

function getUserPool() {
  const userPoolId = import.meta.env.VITE_COGNITO_USER_POOL_ID;
  const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID;
  if (!userPoolId || !clientId) {
    throw new Error(
      "Cognito configuration missing. Set VITE_COGNITO_USER_POOL_ID and VITE_COGNITO_CLIENT_ID."
    );
  }
  return new CognitoUserPool({
    UserPoolId: userPoolId,
    ClientId: clientId,
  });
}

export function getToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function signIn(email, password) {
  return new Promise((resolve, reject) => {
    let userPool;
    try {
      userPool = getUserPool();
    } catch (err) {
      reject(err);
      return;
    }

    const authenticationDetails = new AuthenticationDetails({
      Username: email.trim(),
      Password: password,
    });

    const cognitoUser = new CognitoUser({
      Username: email.trim(),
      Pool: userPool,
    });

    cognitoUser.authenticateUser(authenticationDetails, {
      onSuccess: (result) => {
        const token = result.getIdToken().getJwtToken();
        window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
        resolve({ status: "SUCCESS", token });
      },
      onFailure: (err) => {
        reject(err);
      },
      newPasswordRequired: () => {
        resolve({ status: "NEW_PASSWORD_REQUIRED", cognitoUser });
      },
    });
  });
}

export function completeNewPassword(cognitoUser, newPassword) {
  return new Promise((resolve, reject) => {
    if (!cognitoUser) {
      reject(new Error("Missing Cognito user session for password update."));
      return;
    }
    cognitoUser.completeNewPasswordChallenge(newPassword, {}, {
      onSuccess: (result) => {
        const token = result.getIdToken().getJwtToken();
        window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
        resolve({ status: "SUCCESS", token });
      },
      onFailure: (err) => {
        reject(err);
      },
    });
  });
}

export function signOut() {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
  try {
    const userPool = getUserPool();
    const currentUser = userPool.getCurrentUser();
    if (currentUser) {
      currentUser.signOut();
    }
  } catch {
    // Allow local token cleanup even if Cognito env vars are absent.
  }
}
