import esriConfig from "@arcgis/core/config.js";
import IdentityManager from "@arcgis/core/identity/IdentityManager.js";
import OAuthInfo from "@arcgis/core/identity/OAuthInfo.js";
import Portal from "@arcgis/core/portal/Portal.js";
import { config } from "../config";

const sharingUrl = `${config.portal}/sharing`;

export function configureAuth() {
  esriConfig.portalUrl = config.portal;
  esriConfig.applicationName = "Cotton Market Intelligence Prototype";
  esriConfig.request.useIdentity = false;
  IdentityManager.registerOAuthInfos([new OAuthInfo({
    appId: config.oauthClientId,
    portalUrl: config.portal,
    popup: false,
    flowType: "authorization-code",
  })]);
}

export function validateMembership(user: { orgId?: string | null; privileges?: readonly string[] } | null) {
  if (!user || user.orgId !== config.organizationId) {
    throw new Error("Chat requires a member of the designated ArcGIS Online organization.");
  }
  if (!user.privileges?.includes("portal:user:useAIAssistants")) {
    throw new Error("Your ArcGIS role must include the Use AI assistants privilege. Contact your organization administrator.");
  }
}

async function validateCurrentUser() {
  esriConfig.request.useIdentity = true;
  try {
    const portal = new Portal({ url: config.portal, authMode: "immediate" });
    await portal.load();
    if (portal.id !== config.organizationId) throw new Error("The authenticated portal does not match the designated organization.");
    validateMembership(portal.user ?? null);
  } catch (error) {
    IdentityManager.destroyCredentials();
    esriConfig.request.useIdentity = false;
    throw error;
  }
}

let restoration: Promise<boolean> | undefined;
export function restoreSession() {
  if (restoration) return restoration;
  restoration = (async () => {
    const params = new URLSearchParams(window.location.search);
    const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const oauthError = params.get("error") ?? hash.get("error");
    const returnedCode = params.has("code") || hash.has("code");
    if (oauthError) throw new Error(`ArcGIS sign-in failed: ${params.get("error_description") ?? hash.get("error_description") ?? oauthError}`);
    try {
      await IdentityManager.checkSignInStatus(sharingUrl);
    } catch (error) {
      if (returnedCode) throw new Error(`ArcGIS sign-in could not be completed. Verify the registered redirect URL. ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
    await validateCurrentUser();
    if (returnedCode) window.history.replaceState({}, document.title, window.location.pathname);
    return true;
  })();
  return restoration;
}

export function redirectMismatch(origin = window.location.origin) {
  return origin !== config.developmentRedirectOrigin && origin !== new URL(config.hostedAppUrl).origin;
}

export async function signIn() {
  if (redirectMismatch()) throw new Error(`Use ${config.developmentRedirectOrigin} or ${config.hostedAppUrl} for ArcGIS sign-in.`);
  esriConfig.request.useIdentity = true;
  try {
    await IdentityManager.getCredential(sharingUrl);
    await validateCurrentUser();
    restoration = Promise.resolve(true);
  } catch (error) {
    esriConfig.request.useIdentity = false;
    throw error;
  }
}

export function signOut() {
  IdentityManager.destroyCredentials();
  esriConfig.request.useIdentity = false;
  restoration = undefined;
}
