// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import {
  render,
  screen,
  fireEvent,
  cleanup,
  within,
} from "@testing-library/react";
import NewOrderTab from "../NewOrderTab";
import useOrderStore from "../../../stores/orderStore";

const auth = { isAdmin: false };
vi.mock("../../../queries/suggestions", () => ({ useNoteSuggestions: () => ({ data: undefined }) }));
vi.mock("../../../contexts/AuthContext", () => ({ useAuth: () => auth }));
vi.mock("../../../hooks/useVersionCheck", () => ({
  useVersionCheck: () => false,
}));
vi.mock("../../../queries/menu", () => {
  const items = [
    {
      id: "a",
      name_burmese: "ရှမ်း",
      price: 59,
      is_regular: true,
      is_active: true,
      category: "Noodles",
      extras: [],
    },
  ];
  return { useMenuItems: () => ({ items, refetch: () => {} }) };
});
vi.mock("../../../queries/customers", () => ({
  useCustomerSearch: () => ({ data: [], isFetching: false }),
}));
vi.mock("../../../queries/quickNotes", () => {
  const notes = [];
  return { useQuickNotes: () => ({ notes }), notesByIds: () => [] };
});
vi.mock("../../common/WaitingTimeClock", () => ({ default: () => null }));

const setScreen = (desktop) => {
  window.matchMedia = (q) => ({
    matches: desktop || q === "(min-width: 1px)",
    media: q,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  });
};
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const line = (over = {}) => ({
  cart_id: "l1",
  menu_item_id: "a",
  name_burmese: "ရှမ်း",
  unit_price: 66,
  quantity: 3,
  note: "",
  extras: [],
  ...over,
});

beforeEach(() => {
  auth.isAdmin = false;
  setScreen(false);
  useOrderStore.setState({
    cart: [line()],
    orderType: "dine_in",
    tableNumber: null,
    discountAmount: 0,
    deliveryFee: 0,
    paymentMethod: "unpaid",
    customerInfo: { name: "", phone: "", address: "", buildingInfo: "" },
    notes: "",
    drafts: [],
    editingOrderId: null,
    editingDraftId: null,
  });
});
afterEach(cleanup);

const openBar = () =>
  fireEvent.click(screen.getByRole("button", { name: /View order/ }));

describe("NewOrderTab", () => {
  it("phone: the cart bar shows count and total and opens the order sheet", () => {
    render(<NewOrderTab processOrder={vi.fn()} isProcessing={false} />);
    const bar = screen.getByRole("button", { name: /View order/ });
    expect(bar.textContent).toContain("3");
    expect(bar.textContent).toContain("฿198");
    openBar();
    expect(screen.getAllByText("Current order").length).toBeGreaterThan(0);
  });

  it("phone: Edit note swaps the same sheet to the note view and Save returns to the cart", () => {
    render(<NewOrderTab processOrder={vi.fn()} isProcessing={false} />);
    openBar();
    fireEvent.click(screen.getByRole("button", { name: /Add note/ }));
    expect(screen.getByRole("button", { name: /Back to order/ })).toBeTruthy();
    expect(document.querySelectorAll("[data-vaul-drawer]").length).toBe(1);
    fireEvent.change(screen.getByLabelText("Other note"), {
      target: { value: "hot" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Save note" }));
    expect(useOrderStore.getState().cart[0].note).toBe("hot");
    expect(screen.queryByRole("button", { name: /Back to order/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Process order/ })).toBeTruthy();
  });

  it("staff phone: no type buttons over the menu, Drafts sits in the top bar", () => {
    const slot = document.createElement("div");
    slot.id = "topbar-actions";
    document.body.appendChild(slot);
    render(<NewOrderTab processOrder={vi.fn()} isProcessing={false} />);
    expect(screen.queryByRole("button", { name: "Takeaway" })).toBeNull();
    expect(within(slot).getByRole("button", { name: /Drafts/ })).toBeTruthy();
    slot.remove();
  });

  it("admin phone: Takeaway and Delivery over the menu, no Dine in", () => {
    auth.isAdmin = true;
    render(<NewOrderTab processOrder={vi.fn()} isProcessing={false} />);
    expect(screen.getByRole("button", { name: "Delivery" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Dine in" })).toBeNull();
  });

  it("staff get no Discount box (discounts are admin-only); admins do", () => {
    render(<NewOrderTab processOrder={vi.fn()} isProcessing={false} />);
    openBar();
    expect(screen.queryByRole("button", { name: /Discount/ })).toBeNull();
    cleanup();
    auth.isAdmin = true;
    render(<NewOrderTab processOrder={vi.fn()} isProcessing={false} />);
    openBar();
    expect(screen.getByRole("button", { name: /Discount/ })).toBeTruthy();
  });

  it("phone cart sheet: Copy in the sheet header, title shown once", () => {
    render(<NewOrderTab processOrder={vi.fn()} isProcessing={false} />);
    openBar();
    const drawer = document.querySelector("[data-vaul-drawer]");
    expect(within(drawer).getAllByText("Current order")).toHaveLength(1);
    const copy = within(drawer).getByRole("button", { name: /Copy/ });
    expect(copy.closest("[data-sheet-body]")).toBeNull();
  });

  it("desktop: the order panel is inline, with no cart bar", () => {
    setScreen(true);
    render(<NewOrderTab processOrder={vi.fn()} isProcessing={false} />);
    expect(screen.queryByRole("button", { name: /View order/ })).toBeNull();
    expect(screen.getByText("Current order")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Process order/ })).toBeTruthy();
  });

  it("staff holding a delivery order falls back to dine in", () => {
    useOrderStore.setState({ orderType: "delivery" });
    render(<NewOrderTab processOrder={vi.fn()} isProcessing={false} />);
    expect(useOrderStore.getState().orderType).toBe("dine_in");
  });

  it("starts at dine in every time the screen opens (takeaway is tapped per order)", () => {
    useOrderStore.setState({ orderType: "takeaway" });
    const { unmount } = render(
      <NewOrderTab processOrder={vi.fn()} isProcessing={false} />,
    );
    unmount();
    render(<NewOrderTab processOrder={vi.fn()} isProcessing={false} />);
    expect(useOrderStore.getState().orderType).toBe("dine_in");
  });

  it("a preloaded edit renders and Process calls processOrder", () => {
    setScreen(true);
    useOrderStore.setState({
      editingOrderId: "o1",
      cart: [line({ quantity: 1 })],
    });
    const processOrder = vi.fn();
    render(<NewOrderTab processOrder={processOrder} isProcessing={false} />);
    fireEvent.click(screen.getByRole("button", { name: /Process order/ }));
    expect(processOrder).toHaveBeenCalled();
  });

  it("Clear with the sheet open closes the sheet", () => {
    render(<NewOrderTab processOrder={vi.fn()} isProcessing={false} />);
    openBar();
    const drawer = document.querySelector("[data-vaul-drawer]");
    fireEvent.click(within(drawer).getByRole("button", { name: "Clear" }));
    expect(useOrderStore.getState().cart).toHaveLength(0);
    expect(screen.queryByRole("button", { name: /View order/ })).toBeNull();
    const after = document.querySelector("[data-vaul-drawer]");
    expect(!after || after.getAttribute("data-state") === "closed").toBe(true);
  });
});
