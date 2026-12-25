import { expect, it } from "vitest";
import { inviteCode, makeLobbyCode } from "@/components/game/online";

it("an invite link opens only codes the game makes", () => {
  const code = makeLobbyCode();
  expect(inviteCode(`?join=${code}`)).toBe(code);
  expect(inviteCode("?join=k7qx")).toBe("K7QX");
  for (const bad of ["", "?join=", "?join=K7Q", "?join=K7QXA", "?join=K0QX", "?join=<b>x", "?ch=K7QX"]) expect(inviteCode(bad)).toBeNull();
});
