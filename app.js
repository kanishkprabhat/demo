(function () {
  "use strict";

  const formatINR = (num) =>
    "Rs. " + Number(num).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const formatINRShort = (num) =>
    "₹" + Number(num).toLocaleString("en-IN");

  // 1. Dialog light-dismiss fallback for browsers lacking <dialog closedby="any">
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const isOutside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener("pointerdown", (e) => {
        pressedOutside = isOutside(e, dialog);
      });
      dialog.addEventListener("pointerup", (e) => {
        if (pressedOutside && isOutside(e, dialog)) dialog.close();
      });
    }
  }

  // Clear stale returnValue on close
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("close", () => {
      dialog.returnValue = "";
    });
  }

  // 2. Mobile Nav Dialog
  const menuBtn = document.getElementById("open-menu-btn");
  const navDialog = document.getElementById("mobile-nav-dialog");
  if (menuBtn && navDialog) {
    menuBtn.addEventListener("click", () => navDialog.showModal());
  }

  // 3. Scroll-Snap Carousel with Live Marker Sync & Settled Status Announcement
  const carousel = document.querySelector(".carousel");
  if (carousel) {
    const track = carousel.querySelector(".carousel-track");
    const slides = Array.from(carousel.querySelectorAll(".carousel-slide"));
    const prevBtn = carousel.querySelector('[data-direction="previous"]');
    const nextBtn = carousel.querySelector('[data-direction="next"]');
    const thumbs = Array.from(carousel.querySelectorAll(".carousel-thumb"));
    const statusEl = carousel.querySelector(".carousel-status");

    let currentIndex = 0;
    let settledIndex = 0;
    let pendingTarget = null;
    let expectedLeft = 0;
    let requestedAt = 0;
    let rafPending = false;
    let settleTimer = null;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const setActiveThumb = (idx) => {
      thumbs.forEach((btn, i) => {
        if (i === idx) {
          btn.setAttribute("aria-current", "true");
        } else {
          btn.removeAttribute("aria-current");
        }
      });
    };

    const getNearestSlideIndex = () => {
      const center = track.scrollLeft + track.clientWidth / 2;
      let bestIdx = 0;
      let bestDist = Infinity;
      slides.forEach((slide, idx) => {
        const slideCenter = slide.offsetLeft + slide.offsetWidth / 2;
        const dist = Math.abs(center - slideCenter);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      });
      return bestIdx;
    };

    const goToSlide = (idx) => {
      const wrapped = (idx + slides.length) % slides.length;
      const targetSlide = slides[wrapped];
      pendingTarget = wrapped;
      expectedLeft = targetSlide.offsetLeft;
      requestedAt = Date.now();
      currentIndex = wrapped;
      setActiveThumb(wrapped);
      track.scrollTo({
        left: expectedLeft,
        behavior: reducedMotion ? "auto" : "smooth",
      });
      clearTimeout(settleTimer);
      settleTimer = setTimeout(handleSettle, 550);
    };

    const handleSettle = () => {
      // Ignore stale scrollend fired when a rapid click replaces an in-flight smooth scroll
      if (
        pendingTarget !== null &&
        Math.abs(track.scrollLeft - expectedLeft) > 4 &&
        Date.now() - requestedAt < 500
      ) {
        return;
      }
      const idx = getNearestSlideIndex();
      pendingTarget = null;
      currentIndex = idx;
      setActiveThumb(idx);
      if (idx !== settledIndex && statusEl) {
        settledIndex = idx;
        statusEl.textContent = `Slide ${idx + 1} of ${slides.length}`;
      }
    };

    prevBtn?.addEventListener("click", () => {
      const base = pendingTarget !== null ? pendingTarget : currentIndex;
      goToSlide(base - 1);
    });

    nextBtn?.addEventListener("click", () => {
      const base = pendingTarget !== null ? pendingTarget : currentIndex;
      goToSlide(base + 1);
    });

    thumbs.forEach((thumb, idx) => {
      thumb.addEventListener("click", () => goToSlide(idx));
    });

    track.addEventListener(
      "scroll",
      () => {
        if (!("onscrollend" in window)) {
          clearTimeout(settleTimer);
          settleTimer = setTimeout(handleSettle, 140);
        }
        if (pendingTarget !== null || rafPending) return;
        rafPending = true;
        requestAnimationFrame(() => {
          rafPending = false;
          const idx = getNearestSlideIndex();
          if (idx !== currentIndex) {
            currentIndex = idx;
            setActiveThumb(idx);
          }
        });
      },
      { passive: true }
    );

    if ("onscrollend" in window) {
      track.addEventListener("scrollend", handleSettle);
    }

    setActiveThumb(0);
  }

  // 4. Pack Variant, Quantity & Price Synchronization
  const packInputs = Array.from(document.querySelectorAll('input[name="pack"]'));
  const heroPriceEl = document.getElementById("hero-sale-price");
  const heroMrpEl = document.getElementById("hero-mrp-price");
  const heroDiscountEl = document.getElementById("hero-discount-badge");
  const bestPriceEl = document.getElementById("offer-best-price");

  const stickyPriceEl = document.getElementById("sticky-sale-price");
  const stickyMrpEl = document.getElementById("sticky-mrp-price");
  const stickyDiscountEl = document.getElementById("sticky-discount-badge");
  const stickyPackEl = document.getElementById("sticky-pack-label");

  const qtyInputs = Array.from(document.querySelectorAll(".qty-value"));
  const minusBtns = Array.from(document.querySelectorAll("[data-qty-minus]"));
  const plusBtns = Array.from(document.querySelectorAll("[data-qty-plus]"));

  let state = {
    qty: 1,
    packName: "Pack Of One",
    price: 1350,
    mrp: 1800,
    savePct: 25,
    prepaidPrice: 1215,
    supply: "60-Day Supply",
    thumb: "",
  };

  const readSelectedPack = () => {
    const checked = packInputs.find((i) => i.checked) || packInputs[0];
    if (!checked) return;
    state.packName = checked.dataset.label || "Pack Of One";
    state.price = Number(checked.dataset.price || 1350);
    state.mrp = Number(checked.dataset.mrp || 1800);
    state.savePct = Number(checked.dataset.save || 25);
    state.prepaidPrice = Number(checked.dataset.prepaid || Math.round(state.price * 0.9));
    state.supply = checked.dataset.supply || "";
    state.thumb = checked.dataset.thumb || "";
  };

  const syncUI = () => {
    const totalSale = state.price * state.qty;
    const totalMrp = state.mrp * state.qty;
    const totalPrepaid = state.prepaidPrice * state.qty;

    if (heroPriceEl) heroPriceEl.textContent = formatINR(totalSale);
    if (heroMrpEl) heroMrpEl.textContent = formatINR(totalMrp);
    if (heroDiscountEl) heroDiscountEl.textContent = `-${state.savePct}% OFF`;
    if (bestPriceEl) bestPriceEl.textContent = formatINRShort(totalPrepaid);

    if (stickyPriceEl) stickyPriceEl.textContent = formatINRShort(totalSale);
    if (stickyMrpEl) stickyMrpEl.textContent = `MRP ${formatINRShort(totalMrp)}`;
    if (stickyDiscountEl) stickyDiscountEl.textContent = `${state.savePct}% OFF`;
    if (stickyPackEl) stickyPackEl.textContent = `${state.packName} · ${state.supply}`;

    qtyInputs.forEach((input) => {
      input.value = String(state.qty);
    });
  };

  packInputs.forEach((input) => {
    input.addEventListener("change", () => {
      readSelectedPack();
      syncUI();
    });
  });

  minusBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.qty > 1) {
        state.qty -= 1;
        syncUI();
      }
    });
  });

  plusBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (state.qty < 10) {
        state.qty += 1;
        syncUI();
      }
    });
  });

  readSelectedPack();
  syncUI();

  // 5. Sticky Purchase Bar Visibility (Hide while hero triggers are visible)
  const stickyBar = document.getElementById("sticky-purchase-bar");
  const heroTriggerSentinel = document.getElementById("hero-purchase-triggers");
  if (stickyBar && heroTriggerSentinel && "IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry.isIntersecting && entry.boundingClientRect.top < 0) {
          stickyBar.classList.add("is-visible");
        } else {
          stickyBar.classList.remove("is-visible");
        }
      },
      { threshold: 0 }
    );
    observer.observe(heroTriggerSentinel);
  }

  // 6. Frequently Bought Together Bundle Calculator
  const bundleChecks = Array.from(document.querySelectorAll(".bundle-item-check"));
  const bundleTotalEl = document.getElementById("bundle-total-price");
  const bundleCountEl = document.getElementById("bundle-selected-count");
  const bundleAddBtn = document.getElementById("bundle-add-btn");

  const updateBundleSummary = () => {
    const selected = bundleChecks.filter((c) => c.checked);
    const total = selected.reduce((sum, c) => sum + Number(c.dataset.price || 0), 0);
    if (bundleCountEl) bundleCountEl.textContent = String(selected.length);
    if (bundleTotalEl) bundleTotalEl.textContent = formatINR(total);
    if (bundleAddBtn) bundleAddBtn.disabled = selected.length === 0;
  };

  bundleChecks.forEach((chk) => chk.addEventListener("change", updateBundleSummary));
  updateBundleSummary();

  // 7. Interactive Cart & Checkout Preview Dialogs
  const cartDialog = document.getElementById("cart-dialog");
  const cartBodyEl = document.getElementById("cart-dialog-items");
  const cartSubtotalEl = document.getElementById("cart-dialog-subtotal");
  const cartPrepaidEl = document.getElementById("cart-dialog-prepaid");
  const headerCartBadge = document.getElementById("header-cart-count");
  const headerCartBtn = document.getElementById("open-cart-btn");

  let cartItems = [];

  const renderCart = () => {
    if (!cartBodyEl || !cartSubtotalEl || !cartPrepaidEl) return;
    if (cartItems.length === 0) {
      cartBodyEl.innerHTML = "<p>Your cart is empty. Select a pack above to preview checkout.</p>";
      cartSubtotalEl.textContent = "Rs. 0.00";
      cartPrepaidEl.textContent = "Rs. 0.00";
      if (headerCartBadge) headerCartBadge.textContent = "0";
      return;
    }

    const totalCount = cartItems.reduce((s, item) => s + item.qty, 0);
    const subtotal = cartItems.reduce((s, item) => s + item.price * item.qty, 0);
    const prepaid = Math.round(subtotal * 0.9);

    if (headerCartBadge) headerCartBadge.textContent = String(totalCount);
    cartSubtotalEl.textContent = formatINR(subtotal);
    cartPrepaidEl.textContent = formatINR(prepaid);

    cartBodyEl.innerHTML = cartItems
      .map(
        (item) => `
      <div style="display:flex;justify-content:space-between;gap:0.75rem;padding:0.65rem;border:1px solid #e5e7eb;border-radius:8px;">
        <div>
          <strong style="display:block;font-size:0.88rem;">${item.title}</strong>
          <span style="font-size:0.78rem;color:#5f6672;">${item.variant} × ${item.qty}</span>
        </div>
        <div style="font-weight:700;white-space:nowrap;">${formatINR(item.price * item.qty)}</div>
      </div>`
      )
      .join("");
  };

  const addMainProductToCart = () => {
    const productName = document.body.dataset.productShort || "Vāyas CoQ10 6-in-1";
    const existing = cartItems.find((i) => i.variant === state.packName && i.title === productName);
    if (existing) {
      existing.qty += state.qty;
    } else {
      cartItems.push({
        title: productName,
        variant: state.packName,
        qty: state.qty,
        price: state.price,
      });
    }
    renderCart();
    cartDialog?.showModal();
  };

  for (const btn of document.querySelectorAll("[data-add-to-cart]")) {
    btn.addEventListener("click", addMainProductToCart);
  }

  bundleAddBtn?.addEventListener("click", () => {
    for (const chk of bundleChecks) {
      if (!chk.checked) continue;
      const title = chk.dataset.title || "Vāyas Supplement";
      const price = Number(chk.dataset.price || 0);
      const existing = cartItems.find((i) => i.title === title);
      if (existing) {
        existing.qty += 1;
      } else {
        cartItems.push({ title, variant: "Single Pack", qty: 1, price });
      }
    }
    renderCart();
    cartDialog?.showModal();
  });

  headerCartBtn?.addEventListener("click", () => {
    renderCart();
    cartDialog?.showModal();
  });

  const buyNowDialog = document.getElementById("buy-now-dialog");
  const buyNowSummary = document.getElementById("buy-now-summary");
  for (const btn of document.querySelectorAll("[data-buy-now]")) {
    btn.addEventListener("click", () => {
      const totalSale = state.price * state.qty;
      const prepaidTotal = state.prepaidPrice * state.qty;
      if (buyNowSummary) {
        buyNowSummary.innerHTML = `
          <p style="margin:0;"><strong>Selection:</strong> ${document.body.dataset.productShort} — ${state.packName} (×${state.qty})</p>
          <p style="margin:0;"><strong>Standard Total:</strong> ${formatINR(totalSale)}</p>
          <p style="margin:0;color:#15803d;font-weight:700;"><strong>Prepaid Express Total (Extra 10% OFF):</strong> ${formatINR(prepaidTotal)}</p>
          <p style="margin:0;font-size:0.82rem;color:#5f6672;">Includes Free Shipping &amp; UPI / Card / NetBanking support (visualization preview).</p>
        `;
      }
      buyNowDialog?.showModal();
    });
  }

  // 8. Share Button
  const shareBtn = document.getElementById("share-product-btn");
  const shareStatus = document.getElementById("share-status");
  if (shareBtn) {
    shareBtn.addEventListener("click", async () => {
      const shareData = {
        title: document.title,
        url: window.location.href,
      };
      try {
        if (navigator.share) {
          await navigator.share(shareData);
          return;
        }
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(window.location.href);
        }
      } catch (_) {
        // Ignore user-cancelled share sheet or clipboard permission fallback
      }
      if (shareStatus) {
        shareStatus.textContent = "Link copied to clipboard";
        setTimeout(() => {
          shareStatus.textContent = "";
        }, 2500);
      }
    });
  }
})();
