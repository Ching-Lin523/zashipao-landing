"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { deviceTimeZone, isValidTimeZone } from "@/lib/timeZone";
import { browserAuth } from "@/lib/supabase/browser";

type TimeZoneState = {
  ready: boolean; timeZone: string; deviceZone: string; isManual: boolean;
  saving: boolean; loading: boolean; error: string;
  chooseTimeZone: (value: string) => void;
  restoreDeviceTimeZone: () => void;
};
const TimeZoneContext = createContext<TimeZoneState | null>(null);

export function TimeZoneProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [deviceZone, setDeviceZone] = useState("UTC");
  const [manualZone, setManualZone] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const owner = useRef<string | null>(null);
  const generation = useRef(0);
  const busy = useRef(false);
  const loadingRef = useRef(true);

  useEffect(() => {
    const client = browserAuth();
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    setDeviceZone(deviceTimeZone());
    setReady(true);
    const load = async (id: string | null, ticket: number) => {
      try {
        if (!id) return;
        const { data, error } = await client.from("user_preferences").select("time_zone").eq("user_id", id).maybeSingle();
        if (!alive || ticket !== generation.current) return;
        if (error) throw error;
        const zone = data?.time_zone;
        if (zone != null && !isValidTimeZone(zone)) throw new Error("INVALID_TIME_ZONE");
        setManualZone(zone ?? null);
      } catch {
        if (alive && ticket === generation.current) setError("暫時無法讀取帳號時區，目前使用裝置時區。可重新選擇以儲存。");
      } finally {
        if (alive && ticket === generation.current) { loadingRef.current = false; setLoading(false); }
      }
    };
    const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
      const id = session?.user.id ?? null;
      if (event !== "INITIAL_SESSION" && id === owner.current) return;
      const ticket = ++generation.current;
      owner.current = id;
      busy.current = false;
      loadingRef.current = true;
      setSaving(false); setLoading(true); setManualZone(null); setError("");
      clearTimeout(timer);
      // Defer database access until the auth callback has released its lock.
      timer = setTimeout(() => { void load(id, ticket); }, 0);
    });
    return () => { alive = false; ++generation.current; clearTimeout(timer); subscription.unsubscribe(); };
  }, []);

  async function save(zone: string | null) {
    if (busy.current || loadingRef.current || (zone !== null && !isValidTimeZone(zone))) return;
    const id = owner.current;
    setError("");
    // Signed-out choices are session-only and never imported into an account.
    if (!id) { setManualZone(zone); return; }
    const ticket = generation.current;
    busy.current = true; setSaving(true);
    try {
      const client = browserAuth();
      const { data: { user }, error: authError } = await client.auth.getUser();
      if (ticket !== generation.current) return;
      if (authError || user?.id !== id) throw new Error("AUTH_CHANGED");
      const { error } = await client.from("user_preferences").upsert({ user_id: id, time_zone: zone }, { onConflict: "user_id" });
      if (ticket !== generation.current) return;
      if (error) throw error;
      setManualZone(zone);
    } catch {
      if (ticket === generation.current) setError("時區未儲存，已保留原設定，請稍後再試。");
    } finally {
      if (ticket === generation.current) { busy.current = false; setSaving(false); }
    }
  }

  return <TimeZoneContext.Provider value={{ ready, timeZone: manualZone ?? deviceZone, deviceZone,
    isManual: manualZone !== null, saving, loading, error,
    chooseTimeZone: zone => { void save(zone); }, restoreDeviceTimeZone: () => { void save(null); }
  }}>{children}</TimeZoneContext.Provider>;
}

export function useTimeZone() {
  const value = useContext(TimeZoneContext);
  if (!value) throw new Error("useTimeZone must be used inside TimeZoneProvider");
  return value;
}
