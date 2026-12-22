import { useEffect, useMemo, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { useMenuItems } from "../../queries/menu";
import { useAuth } from "../../contexts/AuthContext";
import useOrderStore from "../../stores/orderStore";
import { useVersionCheck } from "../../hooks/useVersionCheck";
import { useMediaQuery, DESKTOP } from "../../hooks/useMediaQuery";
import { formatBaht } from "../../utils/money";
import { Sheet } from "../ui/Sheet";
import { Button } from "../ui/Button";
import MenuPanel from "./new/MenuPanel";
import OrderPanel from "./new/OrderPanel";
import OrderActions from "./new/OrderActions";
import NoteForm from "./new/NoteForm";
import PaymentForm from "./new/PaymentForm";
import AddonSheet from "./new/AddonSheet";
import ComboSheet from "./new/ComboSheet";
import DraftsSheet from "./new/DraftsSheet";
import DraftsButton from "./new/DraftsButton";
import CopyOrderButton from "./new/CopyOrderButton";
import { TopBarAction } from "../shell/TopBarAction";
import { orderTypesFor, cartCount } from "./new/newOrderLogic";

const PAY_TITLE = { cash: "Cash payment", qr: "QR payment" };

// New Order: menu and order side by side on desktop; on phones the menu, a cart bar and one order sheet.
const NewOrderTab = ({ processOrder, isProcessing }) => {
  // An old page after a deploy may send what the new server rejects: reload first.
  const newVersion = useVersionCheck();
  const { items: allMenuItems } = useMenuItems();
  const { isAdmin } = useAuth();
  const desktop = useMediaQuery(DESKTOP);

  const cart = useOrderStore((s) => s.cart);
  const orderType = useOrderStore((s) => s.orderType);
  const setOrderType = useOrderStore((s) => s.setOrderType);
  const addToCart = useOrderStore((s) => s.addToCart);
  const updateItemNote = useOrderStore((s) => s.updateItemNote);
  const updateChoices = useOrderStore((s) => s.updateChoices);
  const updateQuantity = useOrderStore((s) => s.updateQuantity);
  const setPaymentMethod = useOrderStore((s) => s.setPaymentMethod);
  const total = useOrderStore((s) => s.getTotalAmount());

  const [sheetOpen, setSheetOpen] = useState(false); // phone order sheet
  const [view, setView] = useState("cart"); // "cart" | "note" | "payment"
  const [noteItem, setNoteItem] = useState(null);
  const [pendingPay, setPendingPay] = useState(null);
  const [addonItem, setAddonItem] = useState(null);
  const [comboPick, setComboPick] = useState(null); // { combo, line? }
  const [draftsOpen, setDraftsOpen] = useState(false);

  // Every new order starts as dine in; Takeaway is tapped per order (Damian, 2026-12-08).
  // A delivery started from the Customers page keeps its type.
  useEffect(() => {
    if (!useOrderStore.getState().takeStartedDelivery()) setOrderType("dine_in");
  }, [setOrderType]);
  // Staff can't take delivery; a stored delivery order from an admin falls back.
  useEffect(() => {
    if (!orderTypesFor(isAdmin).some((t) => t.value === orderType))
      setOrderType("dine_in");
  }, [isAdmin, orderType, setOrderType]);

  // Nothing left to show: close the phone sheet.
  useEffect(() => {
    if (cart.length === 0) {
      setSheetOpen(false);
      setView("cart");
    }
  }, [cart.length]);

  const byId = useMemo(() => Object.fromEntries(allMenuItems.map((i) => [i.id, i])), [allMenuItems]);
  const onItem = (item) => {
    if (item.isGroup) return setAddonItem(item);
    if (item.isCombo || item.is_combo) return setComboPick({ combo: item });
    if (item.extras?.length > 0) return setAddonItem(item);
    addToCart(item);
  };
  // A combo line's picks open the combo sheet again (the phone's order sheet closes first: one sheet at a time).
  const editPicks = (line) => {
    const combo = byId[line.menu_item_id];
    if (!combo) return;
    setSheetOpen(false);
    setComboPick({ combo, line });
  };
  const confirmCombo = ({ choices, quantity }) => {
    const { combo, line } = comboPick;
    if (line) {
      updateChoices(line.cart_id, choices);
      if (quantity !== line.quantity) updateQuantity(line.cart_id, quantity - line.quantity);
    } else addToCart(combo, { choices, quantity });
    setComboPick(null);
  };

  const editNote = (line) => {
    const master = allMenuItems.find((m) => m.id === line.menu_item_id);
    setNoteItem({
      ...line,
      id: line.menu_item_id,
      extra_options: master?.extras || [],
      quick_note_ids: master?.quick_note_ids || [],
    });
    setView("note");
  };
  const pay = (method) => {
    setPendingPay(method);
    setView("payment");
  };
  const back = () => {
    setView("cart");
    setNoteItem(null);
  };
  const saveNote = ({ note, extras }) => {
    updateItemNote(noteItem.cart_id, { note, extras });
    back();
  };
  const confirmPay = () => {
    setPaymentMethod(pendingPay);
    back();
  };

  const form =
    view === "note" && noteItem ? (
      <NoteForm id="note-form" item={noteItem} onSave={saveNote} />
    ) : view === "payment" ? (
      <PaymentForm
        id="pay-form"
        amount={total}
        method={pendingPay}
        onMethod={setPendingPay}
        onConfirm={confirmPay}
      />
    ) : null;
  const formFooter = (
    <>
      <Button variant="secondary" onClick={back}>
        Cancel
      </Button>
      <Button type="submit" form={view === "note" ? "note-form" : "pay-form"}>
        {view === "note" ? "Save note" : "Confirm paid"}
      </Button>
    </>
  );
  const formTitle =
    view === "note" ? (noteItem?.name_burmese ?? "") : PAY_TITLE[pendingPay];

  const menu = (
    <MenuPanel
      allMenuItems={allMenuItems}
      isAdmin={isAdmin}
      // Staff phones: no type buttons over the menu (they're above Table), Drafts goes to the top bar.
      showType={desktop || isAdmin}
      showDrafts={desktop || isAdmin}
      onItem={onItem}
      onDrafts={() => setDraftsOpen(true)}
    />
  );
  const actions = (
    <OrderActions
      processOrder={processOrder}
      isProcessing={isProcessing}
      newVersion={newVersion}
    />
  );
  const popups = (
    <>
      <AddonSheet
        item={addonItem}
        open={!!addonItem}
        onClose={() => setAddonItem(null)}
        onConfirm={({ item, ...opts }) => {
          addToCart(item ?? addonItem, opts);
          setAddonItem(null);
        }}
      />
      <ComboSheet
        combo={comboPick?.combo}
        line={comboPick?.line}
        byId={byId}
        onConfirm={confirmCombo}
        onClose={() => setComboPick(null)}
      />
      <DraftsSheet open={draftsOpen} onClose={() => setDraftsOpen(false)} />
    </>
  );

  if (desktop)
    return (
      <div className="grid grid-cols-5 gap-5">
        <div className="col-span-3 min-w-0">{menu}</div>
        <div className="col-span-2">
          <div className="sticky top-4 space-y-4 rounded-box bg-base-100 p-5 shadow-card">
            <OrderPanel onEditNote={editNote} onEditPicks={editPicks} onPay={pay} isAdmin={isAdmin} customerFields={false} />
            {actions}
          </div>
        </div>
        <Sheet
          open={view !== "cart"}
          onOpenChange={(o) => !o && back()}
          title={formTitle}
          footer={formFooter}
        >
          {form}
        </Sheet>
        {popups}
      </div>
    );

  const count = cartCount(cart);
  return (
    <div className="pb-24">
      {/* Before the menu, so the search icon lands right beside ☰. */}
      {!isAdmin && (
        <TopBarAction inline={false}>
          <DraftsButton plain onClick={() => setDraftsOpen(true)} />
        </TopBarAction>
      )}
      {menu}
      {count > 0 && (
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="press fixed inset-x-4 bottom-[calc(12px+env(safe-area-inset-bottom))] z-40 flex h-[54px] items-center justify-between rounded-box bg-primary px-4 font-semibold text-primary-content shadow-overlay"
        >
          <span className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-full bg-primary-content text-sm text-primary">
              {count}
            </span>
            View order
          </span>
          <span>{formatBaht(total)}</span>
        </button>
      )}
      <Sheet
        open={sheetOpen}
        onOpenChange={(o) => {
          setSheetOpen(o);
          if (!o) back();
        }}
        title={view === "cart" ? "Current order" : formTitle}
        action={view === "cart" ? <CopyOrderButton /> : null}
        footer={view === "cart" ? actions : formFooter}
      >
        {view === "cart" ? (
          <OrderPanel onEditNote={editNote} onEditPicks={editPicks} onPay={pay} isAdmin={isAdmin} customerFields={!isAdmin} bare />
        ) : (
          <>
            <button
              type="button"
              onClick={back}
              className="press -ml-1 mb-3 flex h-10 items-center gap-1 text-sm font-medium text-secondary"
            >
              <ChevronLeft className="size-4" aria-hidden />
              Back to order
            </button>
            {form}
          </>
        )}
      </Sheet>
      {popups}
    </div>
  );
};

export default NewOrderTab;
