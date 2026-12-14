import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { signIn } from "../../src/actions/auth";
import { signInUser } from "../../src/data/userQueryFunctions";

vi.mock("../../src/actions/auth", () => ({ signIn: vi.fn() }));
vi.mock("../../src/actions/users", () => ({
  getAllUsers: vi.fn(),
  getLatestUsers: vi.fn(),
  getUserById: vi.fn(),
  getCuratedUsers: vi.fn(),
}));

it("sends only credentials to the server action, excluding React Query context", async () => {
  const mutation = new MutationObserver(new QueryClient(), { mutationFn: signInUser });
  const input = { identifier: "Alice", password: "test" };
  await mutation.mutate(input);
  expect(signIn).toHaveBeenCalledExactlyOnceWith(input);
});
