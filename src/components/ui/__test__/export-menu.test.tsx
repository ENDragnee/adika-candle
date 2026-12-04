import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PermissionsProvider } from "@/components/providers/permissions-provider";
import { ExportMenu } from "../export-menu";

const columns = [
  { header: "Name", value: (row: { name: string }) => row.name },
];

function renderWith(permissions: string[]) {
  return render(
    <PermissionsProvider permissions={permissions}>
      <ExportMenu filename="rows" columns={columns} rows={[{ name: "a" }]} />
    </PermissionsProvider>,
  );
}

describe("ExportMenu", () => {
  it("shows the Export button with data:export", () => {
    renderWith(["stock:read", "data:export"]);
    expect(screen.getByRole("button", { name: /export/i })).toBeTruthy();
  });

  it("renders nothing without data:export (Inventory Manager)", () => {
    const { container } = renderWith(["stock:read", "sale:read"]);
    expect(container.innerHTML).toBe("");
  });
});
