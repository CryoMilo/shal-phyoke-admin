import { supabase } from "../services/supabase";
import { run } from "./client";

// The buying system (docs/overhaul/2026-12-29-buying-system-design.md). Staff only go through the functions.
const call = (name, args) => run(supabase.rpc(name, args));

// { me, rounds, on_way, arrivals, emergency, coming, items, help }: what this person has to do, has, and can volunteer for.
export const getMine = () => call("buy_mine");
export const saveCount = ({ round, counts }) => call("buy_save_count", { p_round: round, p_counts: counts });
export const saveArrival = ({ round, lines }) => call("buy_save_arrival", { p_round: round, p_lines: lines });
export const volunteer = ({ round, person }) => call("buy_volunteer", { p_round: round, p_person: person });
export const giveBack = ({ round, person }) => call("buy_give_back", { p_round: round, p_person: person });

// { id, state, me, items, people, choices }; id is null when none is open.
export const getEmergency = () => call("buy_emergency");
export const addEmergency = (items) => call("buy_emergency_add", { p_items: items });
export const setEmergencyQty = ({ item, qty }) => call("buy_emergency_qty", { p_item: item, p_qty: qty });
export const passEmergency = (people) => call("buy_emergency_pass", { p_people: people });

// Admins only from here.
export const getBoard = () => call("buy_board");
export const startCount = (vendor) => call("buy_start", { p_vendor: vendor });
export const orderRound = ({ round, lines, arrives }) => call("buy_order", { p_round: round, p_lines: lines, p_arrives: arrives });
// It arrived: picks who checks it and plays the vendor's sound.
export const isHere = (round) => call("buy_here", { p_round: round });
export const closeRound = (round) => call("buy_close", { p_round: round });
// prices: { item id: price }, the ones that were different on the bill.
export const payRound = ({ round, amount, how, due, prices }) => call("buy_pay", { p_round: round, p_amount: amount, p_how: how, p_due: due ?? null, p_prices: prices });
export const assignItems = (map) => call("buy_assign", { p: map });
export const setCheckers = (people) => call("buy_set_checkers", { p_people: people });
export const deleteVendor = (vendor) => call("buy_delete_vendor", { p_vendor: vendor });

export const listItems = () => run(supabase.from("buy_items").select("*").is("removed_at", null).order("position").order("name_my"));
export const listVendors = () => run(supabase.from("buy_vendors").select("*").is("removed_at", null).order("position"));
export const listUnits = () => run(supabase.from("buy_units").select("*").order("position").order("en"));
const save = (table) => ({ id, ...row }) => run(id ? supabase.from(table).update(row).eq("id", id) : supabase.from(table).insert(row));
export const saveItem = save("buy_items");
export const saveVendor = save("buy_vendors");
// A unit has its own id, so add says it is new.
export const saveUnit = ({ add, ...row }) => (add ? run(supabase.from("buy_units").insert(row)) : save("buy_units")(row));
