// Expiring workspace credentials stay in memory, never in URLs or localStorage.
let workspaceCredential = "";
export function getWorkspaceCredential() {
  return workspaceCredential;
}
export function setWorkspaceCredential(value: string) {
  workspaceCredential = value.trim();
}
