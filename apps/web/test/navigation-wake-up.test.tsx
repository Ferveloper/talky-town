// @vitest-environment jsdom
import { startTransition, use, useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom/vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NavigationWakeUp } from "../components/layout/navigation-wake-up";
import { onRouterTransitionStart } from "../instrumentation-client";

/** Page data that becomes ready without telling React, like the signal lost in react#36134. */
function silentPage() {
  const page = { status: "pending", value: "", then: () => undefined };
  return {
    data: page as unknown as Promise<string>,
    arrive: () => Object.assign(page, { status: "fulfilled", value: "Nueva página" }),
  };
}

function Router({ next }: { next: Promise<string> }) {
  const [page, setPage] = useState<string | Promise<string>>("Página anterior");
  return (
    <>
      <h1>{typeof page === "string" ? page : use(page)}</h1>
      <button
        onClick={() => {
          onRouterTransitionStart();
          startTransition(() => setPage(next));
        }}
      >
        Navegar
      </button>
    </>
  );
}

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
// Awaited: a synchronous act() would drop the suspended render and hide what is under test.
const navigate = () =>
  act(async () => void fireEvent.click(screen.getByRole("button", { name: "Navegar" })));

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("NavigationWakeUp", () => {
  it("completes a navigation whose ready signal was lost", async () => {
    const { data, arrive } = silentPage();
    render(
      <>
        <NavigationWakeUp />
        <Router next={data} />
      </>,
    );
    await navigate();
    await advance(50);
    arrive();
    expect(screen.getByRole("heading")).toHaveTextContent("Página anterior");
    await advance(50);
    expect(screen.getByRole("heading")).toHaveTextContent("Nueva página");
  });

  it("keeps waking a slow navigation until its page arrives", async () => {
    const { data, arrive } = silentPage();
    render(
      <>
        <NavigationWakeUp />
        <Router next={data} />
      </>,
    );
    await navigate();
    await advance(5000);
    expect(screen.getByRole("heading")).toHaveTextContent("Página anterior");
    arrive();
    await advance(3000);
    expect(screen.getByRole("heading")).toHaveTextContent("Nueva página");
  });

  it("reproduces the stuck page without the component", async () => {
    const { data, arrive } = silentPage();
    render(<Router next={data} />);
    await navigate();
    await advance(50);
    arrive();
    await advance(30000);
    expect(screen.getByRole("heading")).toHaveTextContent("Página anterior");
  });

  it("stays idle without navigations and leaves no timers behind", () => {
    const { unmount } = render(<NavigationWakeUp />);
    expect(vi.getTimerCount()).toBe(0);
    onRouterTransitionStart();
    const scheduled = vi.getTimerCount();
    expect(scheduled).toBeGreaterThan(0);
    // A second navigation replaces the pending wake-ups instead of adding to them.
    onRouterTransitionStart();
    expect(vi.getTimerCount()).toBe(scheduled);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    onRouterTransitionStart();
    expect(vi.getTimerCount()).toBe(0);
  });
});
