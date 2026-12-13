import type { PermissionRepository } from "./permission.repository.js";
import type { PermissionRecord } from "../../types.js";

export class PermissionsService {
  constructor(private readonly repository: PermissionRepository) {}

  async listGroupedByModule() {
    const permissions = await this.repository.listPermissions();
    const byModule = new Map<
      string,
      { module: string; menus: PermissionRecord[]; actions: PermissionRecord[] }
    >();

    for (const perm of permissions) {
      let group = byModule.get(perm.module);
      if (!group) {
        group = { module: perm.module, menus: [], actions: [] };
        byModule.set(perm.module, group);
      }
      if (perm.type === "MENU") {
        group.menus.push(perm);
      } else {
        group.actions.push(perm);
      }
    }

    return { modules: Array.from(byModule.values()) };
  }
}
