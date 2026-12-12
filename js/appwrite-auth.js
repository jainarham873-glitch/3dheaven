const APPWRITE_ESM_URL = "https://cdn.jsdelivr.net/npm/appwrite@17.0.0/+esm";

let sdkPromise = null;

async function getAppwriteSdk() {
  if (!sdkPromise) {
    sdkPromise = import(APPWRITE_ESM_URL);
  }
  return sdkPromise;
}

async function createAccountClient({ endpoint, projectId }) {
  if (!endpoint || !projectId) {
    throw new Error("Appwrite Endpoint and Project ID are required.");
  }
  const { Client, Account, OAuthProvider } = await getAppwriteSdk();
  const client = new Client().setEndpoint(endpoint).setProject(projectId);
  return { account: new Account(client), OAuthProvider };
}

export async function startAppwriteGithubOAuth({ endpoint, projectId }) {
  const { account, OAuthProvider } = await createAccountClient({ endpoint, projectId });
  const baseUrl = `${window.location.origin}${window.location.pathname}`;
  const successUrl = `${baseUrl}?auth=success${window.location.hash}`;
  const failureUrl = `${baseUrl}?auth=failed${window.location.hash}`;

  account.createOAuth2Session(
    OAuthProvider.Github,
    successUrl,
    failureUrl,
    ["public_repo", "read:user"],
  );
}

export async function getAppwriteGithubToken({ endpoint, projectId }) {
  if (!endpoint || !projectId) return null;
  try {
    const { account } = await createAccountClient({ endpoint, projectId });
    const session = await account.getSession("current");
    if (session?.provider === "github" && session?.providerAccessToken) {
      return session.providerAccessToken;
    }
    const { identities } = await account.listIdentities();
    const ghIdentity = (identities || []).find((i) => i.provider === "github");
    return ghIdentity?.providerAccessToken || null;
  } catch {
    return null;
  }
}

export async function signOutAppwrite({ endpoint, projectId }) {
  if (!endpoint || !projectId) return;
  try {
    const { account } = await createAccountClient({ endpoint, projectId });
    await account.deleteSession("current");
  } catch {
    // Ignore if no active Appwrite session
  }
}
