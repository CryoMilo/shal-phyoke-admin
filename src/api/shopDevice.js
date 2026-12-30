import { supabase } from "../services/supabase";
import { run } from "./client";

// The shop laptop (print-bridge and the window on top of it). command: a button press to follow (its id).
export const getShopDevice = (command = null) => run(supabase.rpc("shop_device_view", { p_command: command }));
export const sendDeviceCommand = (command) => run(supabase.rpc("shop_device_command", { p_command: command }));
export const cancelSavedUpdate = () => run(supabase.rpc("shop_device_cancel_update"));
export const setDeviceVolume = (volume) => run(supabase.rpc("shop_device_volume", { p_volume: volume }));
export const playSound = (sound, title) => run(supabase.rpc("play_sound", { p_sound: sound, p_title: title }));
