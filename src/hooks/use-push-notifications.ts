import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useProfile } from "@/context/ProfileContext";
import { apiDelete, apiGet, apiPost } from "@/lib/api";
import { urlBase64ToUint8Array } from "@/lib/push";

export function usePushNotifications() {
  const { profile } = useProfile();
  const supported =
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

  const [permission, setPermission] = useState<
    NotificationPermission | "unsupported"
  >(supported ? Notification.permission : "unsupported");
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    if (!supported) return;
    setPermission(Notification.permission);
    if (!profile) {
      setSubscribed(false);
      return;
    }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg) {
        setSubscribed(false);
        return;
      }
      const sub = await reg.pushManager.getSubscription();
      setSubscribed(!!sub);
    } catch {
      // 讀不到訂閱狀態就當未訂閱，不讓背景檢查變成未處理的 rejection；
      // 使用者按下開啟推播時 subscribe 會再完整報錯。
      setSubscribed(false);
    }
  }, [supported, profile]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const subscribe = useCallback(async () => {
    if (!supported || !profile) return;
    setBusy(true);
    try {
      const perm = await Notification.requestPermission();
      setPermission(perm);
      if (perm !== "granted") {
        toast.error("未允許通知權限，無法開啟推播。請在瀏覽器網站設定允許通知後再試。");
        return;
      }

      const reg = await navigator.serviceWorker.register("/sw.js");
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const data = await apiGet<{ publicKey?: string }>("/api/push/public-key");
        const publicKey = data?.publicKey;
        if (!publicKey) {
          toast.error("伺服器尚未設定推播金鑰，請聯絡管理者設定後再試");
          return;
        }
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(publicKey),
        });
      }

      const json = sub.toJSON();
      const endpoint = json.endpoint;
      const p256dh = json.keys?.p256dh;
      const auth = json.keys?.auth;
      if (!endpoint || !p256dh || !auth) {
        toast.error("無法取得訂閱資訊，請稍後再試");
        return;
      }

      await apiPost("/api/push/subscriptions", {
        profileId: profile.id,
        endpoint,
        p256dh,
        auth,
      });

      setSubscribed(true);
      toast.success("已開啟推播通知");
    } catch (err) {
      console.error(err);
      toast.error("開啟通知失敗，請稍後再試");
    } finally {
      setBusy(false);
    }
  }, [supported, profile]);

  const unsubscribe = useCallback(async () => {
    if (!supported || !profile) return;
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await sub.unsubscribe();
        const json = sub.toJSON();
        if (json.endpoint) {
          await apiDelete("/api/push/subscriptions", {
            profileId: profile.id,
            endpoint: json.endpoint,
          });
        }
      }
      setSubscribed(false);
      toast.success("已關閉推播通知");
    } catch (err) {
      console.error(err);
      toast.error("關閉通知失敗，請稍後再試");
    } finally {
      setBusy(false);
    }
  }, [supported, profile]);

  return { supported, permission, subscribed, busy, subscribe, unsubscribe };
}
