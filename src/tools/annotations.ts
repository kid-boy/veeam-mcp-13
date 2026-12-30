/**
 * MCP tool annotations (readOnlyHint, destructiveHint, idempotentHint).
 *
 * Clients use these to decide which calls need the user's confirmation, so the
 * rules fail safe: a tool that matches nothing is reported as a destructive write.
 * test/mcp.test.ts checks them against the HTTP method each tool really sends.
 */
import type { ToolAnnotations } from "@modelcontextprotocol/server";

/** Tools that only read, although their name does not start with Get or View. */
const READ_ONLY = new Set([
  "BrowseCloudEntity",
  "BrowseCloudEntityVirtualMachines",
  "BrowseCloudVaultEntity",
  "DownloadDeploymentKit", // Returns a URL, sends nothing
  "ResolveCloudDirectorHosts",
  "ResolveHyperVHosts",
  "VerifyEncryptionPassword",
]);

/** "Get" tools that start something on the server. */
const NOT_READ_ONLY = new Set(["GetEntraIdTenantRestoreDeviceCode"]);

/** Writes that only add something or start a check, besides Create*, Export* and Rescan*. */
const ADDITIVE = new Set([
  "CloneJob",
  "StartConfigBackup",
  "StartHealthCheckBackup",
  "StartMalwareBackupScan",
  "StartSecurityAnalyzer",
  "GetEntraIdTenantRestoreDeviceCode",
]);

/** Create* tools that can also overwrite an existing object. */
const NOT_ADDITIVE = new Set(["CreateCloudCredsHelperAppliance"]);

/** Update* tools that trigger an action instead of storing a given state. */
const NOT_IDEMPOTENT = new Set(["UpdateLicense", "UpdateServerComponents", "UpdateSingleUseCredentials"]);

export function annotationsFor(name: string): ToolAnnotations {
  // Every tool talks to the one configured Veeam server, not to an open set of systems.
  const openWorldHint = false;

  if (READ_ONLY.has(name) || (/^(Get|View)/.test(name) && !NOT_READ_ONLY.has(name))) {
    return { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint };
  }
  const additive = ADDITIVE.has(name) || (/^(Create|Export|Rescan)/.test(name) && !NOT_ADDITIVE.has(name));
  return {
    readOnlyHint: false,
    destructiveHint: !additive,
    idempotentHint: /^(Update|Modify|Delete)/.test(name) && !NOT_IDEMPOTENT.has(name),
    openWorldHint,
  };
}

/** "GetAllJobsStates" -> "Get All Jobs States" */
export function titleFor(name: string): string {
  const spaced = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2");
  return spaced[0].toUpperCase() + spaced.slice(1);
}
