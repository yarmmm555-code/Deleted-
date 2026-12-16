(function () {
  const { findByProps } = vendetta.metro;
  const { React, ReactNative } = vendetta.metro.common;
  const { storage } = vendetta.plugin;
  const { useProxy } = vendetta.storage;
  const { FormInput, FormRow } = vendetta.ui.components.Forms;
  const { showToast } = vendetta.ui.toasts;
  let running = false;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function call(fn) {
    for (let i = 0; i < 5; i++) {
      try { return await fn(); }
      catch (e) {
        if (e?.status !== 429) throw e;
        await sleep((e.body?.retry_after ?? 5) * 1000 + 500);
      }
    }
    throw new Error("rate limit");
  }

  async function start() {
    if (running) return showToast("الحذف شغال");
    const id = String(storage.channelId || "").trim();
    if (!/^\d{17,20}$/.test(id)) return showToast("آيدي الروم غلط");
    const REST = findByProps("getAPIBaseURL", "get", "del");
    const me = findByProps("getCurrentUser").getCurrentUser().id;
    let before, count = 0, failed = 0;
    running = true;
    showToast("بدأ الحذف");
    try {
      while (running) {
        const query = before ? { limit: 100, before } : { limit: 100 };
        const { body } = await call(() => REST.get({ url: `/channels/${id}/messages`, query }));
        if (!body.length) break;
        before = body[body.length - 1].id;
        for (const m of body) {
          if (!running) break;
          if (m.author.id !== me) continue;
          try {
            await call(() => REST.del({ url: `/channels/${id}/messages/${m.id}` }));
            count++;
          } catch (e) { failed++; }
          await sleep(1500);
        }
        await sleep(800);
      }
      showToast(`انحذف ${count}، فشل ${failed}`);
    } catch (e) {
      showToast(`وقف بسبب خطأ، انحذف ${count}`);
    }
    running = false;
  }

  function Settings() {
    useProxy(storage);
    const h = React.createElement;
    return h(ReactNative.ScrollView, null,
      h(FormInput, {
        title: "آيدي الروم",
        value: storage.channelId || "",
        onChange: (v) => (storage.channelId = v),
      }),
      h(FormRow, {
        label: "ابدأ حذف رسايلي",
        onPress: () => vendetta.ui.alerts.showConfirmationAlert({
          title: "تأكيد",
          content: "بتنحذف كل رسايلك في الروم ومافي استرجاع",
          confirmText: "احذف",
          cancelText: "إلغاء",
          onConfirm: start,
        }),
      }),
      h(FormRow, { label: "إيقاف", onPress: () => { running = false; } })
    );
  }

  return { onUnload: () => { running = false; }, settings: Settings };
})()
