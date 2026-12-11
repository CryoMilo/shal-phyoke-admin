// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach, beforeAll } from "vitest";
import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import NoteForm from "../NoteForm";
import PaymentForm from "../PaymentForm";
import AddonSheet from "../AddonSheet";
import DraftsSheet from "../DraftsSheet";
import useOrderStore from "../../../../stores/orderStore";

vi.mock("../../../../queries/suggestions", () => ({ useNoteSuggestions: () => ({ data: undefined }) }));
vi.mock("../../../../queries/quickNotes", () => {
  // Stable like the real hook's query data.
  const notes = [
    { id: 1, type: "radio", label: "Spicy", options: ["Less", "More"] },
    {
      id: 2,
      type: "multiple",
      label: "Common",
      options: ["No MSG", "No coriander"],
    },
  ];
  return {
    useQuickNotes: () => ({ notes }),
    notesByIds: (list, ids) => list.filter((n) => ids.includes(n.id)),
  };
});
vi.mock("../../../common/WaitingTimeClock", () => ({ default: () => null }));
const toast = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
vi.mock("../../../../utils/toastUtils", () => ({ showToast: toast }));

beforeAll(() => {
  window.matchMedia = (q) => ({
    matches: false,
    media: q,
    addEventListener() {},
    removeEventListener() {},
  });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
});
afterEach(cleanup);

const submit = (id) => fireEvent.submit(document.getElementById(id));

describe("NoteForm", () => {
  it("reads an existing note and saves it back unchanged", () => {
    const onSave = vi.fn();
    const item = {
      name_burmese: "ရှမ်း",
      quick_note_ids: [1, 2],
      note: "Takeaway, Less Spicy, No MSG, extra hot",
      extras: [],
      extra_options: [],
    };
    render(<NoteForm id="nf" item={item} onSave={onSave} />);
    expect(
      screen
        .getByRole("button", { name: /Takeaway/ })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    submit("nf");
    expect(onSave).toHaveBeenCalledWith({
      note: "Takeaway, Less Spicy, No MSG, extra hot",
      extras: [],
    });
  });

  it("a dish no longer on the menu still saves its note", () => {
    const onSave = vi.fn();
    render(
      <NoteForm
        id="nf"
        item={{ name_burmese: "x", note: "", extras: [] }}
        onSave={onSave}
      />,
    );
    fireEvent.change(screen.getByLabelText("Other note"), {
      target: { value: "hot" },
    });
    submit("nf");
    expect(onSave).toHaveBeenCalledWith({ note: "hot", extras: [] });
  });
});

describe("PaymentForm", () => {
  it("shows what is still owed, not in red, and still confirms", () => {
    const onConfirm = vi.fn();
    render(
      <PaymentForm
        id="pf"
        amount={198}
        method="cash"
        onMethod={() => {}}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.change(screen.getByLabelText("Cash received"), {
      target: { value: "100" },
    });
    const owed = screen.getByText(/Amount remaining/).parentElement;
    expect(owed.textContent).toMatch("฿98");
    expect(owed.className).not.toMatch(/text-error/);
    submit("pf");
    expect(onConfirm).toHaveBeenCalled();
  });
  it("Exact fills the total", () => {
    render(
      <PaymentForm
        id="pf"
        amount={198}
        method="cash"
        onMethod={() => {}}
        onConfirm={() => {}}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Exact" }));
    expect(screen.getByLabelText("Cash received").value).toBe("198");
    expect(screen.getByText(/Change/).parentElement.textContent).toMatch("฿0");
  });
});

describe("AddonSheet", () => {
  const extras = [{ id: "e1", name_burmese: "ထမင်း", unit_price: 10 }];
  it("a required add-on must be picked", () => {
    const onConfirm = vi.fn();
    render(
      <AddonSheet
        open
        item={{ name_burmese: "ကြက်", price: 35, requires_addon: true, extras }}
        onClose={() => {}}
        onConfirm={onConfirm}
      />,
    );
    expect(screen.queryByText("No add-on")).toBeNull();
    const add = screen.getByRole("button", { name: /^Add/ });
    expect(add.disabled).toBe(false); // the first add-on is preselected, as before
    fireEvent.click(screen.getByRole("button", { name: /ထမင်း/ }));
    expect(screen.getByRole("button", { name: /^Add/ }).disabled).toBe(true);
  });
  it("without a required add-on it adds plain", () => {
    const onConfirm = vi.fn();
    render(
      <AddonSheet
        open
        item={{ name_burmese: "ကြက်", price: 35, extras }}
        onClose={() => {}}
        onConfirm={onConfirm}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(screen.getByRole("button", { name: /^Add/ }));
    expect(onConfirm).toHaveBeenCalledWith({
      note: null,
      extras: [],
      quantity: 2,
    });
  });
});

describe("DraftsSheet", () => {
  it("loads a draft on tap and deletes only after Confirm", () => {
    const draft = {
      id: "d1",
      orderType: "dine_in",
      tableNumber: 6,
      cart: [{ unit_price: 50, quantity: 2, extras: [] }],
      created_at: new Date().toISOString(),
      notes: "",
    };
    const loadDraft = vi.fn();
    const deleteDraft = vi.fn();
    useOrderStore.setState({ drafts: [draft], loadDraft, deleteDraft });
    const onClose = vi.fn();
    render(<DraftsSheet open onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(deleteDraft).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(deleteDraft).toHaveBeenCalledWith("d1");
    fireEvent.click(screen.getByRole("button", { name: /Table 6/ }));
    expect(loadDraft).toHaveBeenCalledWith(draft);
    expect(toast.success).toHaveBeenCalledWith("Draft restored");
    expect(onClose).toHaveBeenCalled();
  });
});
