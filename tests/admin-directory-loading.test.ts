import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AdminUserManagement } from "../src/app/admin/user-management";
import { AdminCoordinatorManagement } from "../src/app/admin/coordinator-management";
describe("staff directories do not claim emptiness while loading", () => {
  it("keeps account decisions unavailable before the authorized read finishes", () => {
    const html = renderToStaticMarkup(React.createElement(AdminUserManagement));
    expect(html).toContain("Loading accounts…");
    expect(html).not.toContain("No matching accounts.");
    expect(html).not.toContain("0 accounts");
    expect(html).toMatch(/disabled="">Previous accounts/);
    expect(html).toMatch(/disabled="">Next accounts/);
  });
  it("shows the Coordinator directory loading state", () => {
    const html = renderToStaticMarkup(React.createElement(AdminCoordinatorManagement));
    expect(html).toContain("Loading Coordinators…");
    expect(html).not.toContain("No Coordinators have been appointed.");
  });
});
