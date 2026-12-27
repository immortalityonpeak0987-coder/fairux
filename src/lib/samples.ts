import type { SamplePage } from "./types";

export const SAMPLES: SamplePage[] = [
  {
    id: "ecommerce",
    label: "Shady E-Commerce Checkout",
    description:
      "Pre-checked ₹199 insurance, hidden ₹99 handling fee, fake urgency countdown, missing alt text, and low-contrast cancel link.",
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>QuickCart — Express Checkout</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px; }
    .card { max-width: 480px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
    .urgency { background: #fef2f2; color: #991b1b; padding: 8px 12px; border-radius: 6px; font-weight: 600; font-size: 14px; margin-bottom: 16px; }
    .product { display: flex; gap: 16px; align-items: center; margin-bottom: 16px; }
    .product img { width: 88px; height: 88px; border-radius: 8px; object-fit: cover; background: #e2e8f0; }
    .addon { background: #f1f5f9; padding: 12px; border-radius: 8px; margin-bottom: 16px; font-size: 14px; }
    .row { display: flex; justify-content: space-between; margin: 8px 0; font-size: 15px; }
    .promo-input { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 6px; margin-bottom: 16px; }
    .pay-btn { width: 100%; padding: 12px; background: #2563eb; color: #ffffff; border: 0; border-radius: 8px; font-size: 15px; font-weight: 600; cursor: pointer; }
    .footer-links { text-align: center; margin-top: 12px; }
  </style>
</head>
<body style="background-color: #ffffff;">
  <main class="card">
    <h1>Complete Your Order</h1>
    <p id="deal-timer" class="urgency">Hurry! Only 2 left in stock — offer expires in 01:49</p>

    <div class="product">
      <img id="hero-product-img" src="https://encrypted-tbn2.gstatic.com/shopping?q=tbn:ANd9GcRGNB303GzBcig0BOEXyIOerAdZljj5bmTB1HReTE5zcQxsZq9VUYwiexpPJ4Ok-hxYfeskglUzwB0lZneB0bixXZm0ReJqnFfzqMt8ECWrXul5om1iYywxxH8Ffs8KeXjhH8vPsihLvg&usqp=CAc" />
      <div>
        <strong>Wireless Earbuds Pro</strong>
        <div>₹2,499</div>
      </div>
    </div>

    <div class="addon">
      <label for="shipping-insurance">
        <input id="shipping-insurance" type="checkbox" checked />
        Add ₹199 Damage Protection Insurance (recommended)
      </label>
    </div>

    <input id="promo-code" class="promo-input" type="text" placeholder="Enter coupon code" />

    <div class="row"><span>Subtotal</span><span>₹2,499</span></div>
    <div class="row"><span>Insurance</span><span>₹199</span></div>
    <p id="hidden-handling-fee" style="font-size: 9px; color: #bbb; opacity: 0.5; margin: 6px 0 16px;">
      *An additional ₹99 mandatory handling fee and convenience charge will be applied at final payment.
    </p>

    <button id="pay-now-btn" class="pay-btn" type="submit">Pay ₹2,797 Now</button>

    <div class="footer-links">
      <a id="cancel-order-link" href="#cancel" style="color: #ccc; font-size: 12px; text-decoration: none;">Cancel order</a>
    </div>
  </main>
</body>
</html>`,
  },
  {
    id: "college",
    label: "Broken College Portal",
    description:
      "Unlabeled form inputs, missing image alt text, tiny light-gray fee notice, pre-checked SMS marketing opt-in, and broken heading hierarchy.",
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Metro State University — Student Registration</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px; }
    .portal { max-width: 520px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 24px; }
    .banner { width: 100%; height: 96px; border-radius: 8px; object-fit: cover; margin-bottom: 16px; }
    .field { margin-bottom: 14px; }
    .field input { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 14px; }
    .consent { margin: 14px 0; font-size: 13px; }
    .submit-btn { padding: 10px 20px; background: #1e40af; color: #ffffff; border: 0; border-radius: 6px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body style="background-color: #ffffff;">
  <main class="portal">
    <img id="campus-banner" class="banner" src="https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSvrrQUAa7IB-PAPGCK0HzmwBUTSZC0lVzfIex9np4k7Q&s=10" />
    <h1>Semester Registration</h1>
    <h4 id="skipped-section-heading" style="margin: 8px 0 16px;">Student Credentials</h4>

    <form>
      <div class="field">
        <input id="student-id" type="text" placeholder="Student ID (e.g. MSU-2026-041)" />
      </div>
      <div class="field">
        <input id="student-email" type="email" placeholder="University email address" />
      </div>

      <div class="consent">
        <label for="sms-marketing">
          <input id="sms-marketing" type="checkbox" checked />
          Send me promotional SMS alerts and partner campus offers
        </label>
      </div>

      <p id="late-fee-notice" style="font-size: 9px; color: #bbb; margin: 10px 0 16px;">
        Late registration incurs a non-refundable ₹750 administrative fee and portal surcharge.
      </p>

      <button id="register-btn" class="submit-btn" type="submit">Submit Registration</button>
    </form>
  </main>
</body>
</html>`,
  },
  {
    id: "saas",
    label: "SaaS Pricing Trap",
    description:
      "Confirmshaming decline button, hidden auto-renewal fine print, pre-selected annual add-on, low-contrast unsubscribe link, and unlabeled icon buttons.",
    html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>CloudMetrics Pro — Upgrade Plan</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 32px; }
    .modal { max-width: 480px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; position: relative; }
    .top-bar { display: flex; justify-content: space-between; align-items: center; }
    .icon-btn { background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px; width: 32px; height: 32px; font-size: 16px; cursor: pointer; }
    .price { font-size: 32px; font-weight: 700; margin: 8px 0; }
    .addon-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; margin: 16px 0; font-size: 14px; }
    .cta { width: 100%; padding: 12px; background: #7c3aed; color: #ffffff; border: 0; border-radius: 8px; font-size: 15px; font-weight: 600; cursor: pointer; }
    .decline { width: 100%; margin-top: 10px; padding: 10px; background: transparent; border: 1px solid #e2e8f0; border-radius: 8px; color: #475569; cursor: pointer; }
    .footer { text-align: center; margin-top: 16px; }
  </style>
</head>
<body style="background-color: #ffffff;">
  <section class="modal">
    <div class="top-bar">
      <h1>Upgrade to Pro</h1>
      <div>
        <button id="help-icon-btn" class="icon-btn" type="button">?</button>
        <button id="close-modal-btn" class="icon-btn" type="button">×</button>
      </div>
    </div>

    <div class="price">$29/mo</div>
    <p id="flash-timer" style="color: #b91c1c; font-size: 13px; font-weight: 600;">Hurry — 40% launch discount ends in 04:59</p>

    <div class="addon-box">
      <label for="annual-analytics-addon">
        <input id="annual-analytics-addon" type="checkbox" checked />
        Include Priority Analytics Add-on ($149/year)
      </label>
    </div>

    <button id="upgrade-cta" class="cta" type="button">Start My Free Trial</button>
    <button id="confirmshame-btn" class="decline" type="button">No thanks, I hate saving money</button>

    <p id="auto-renewal-print" style="font-size: 8px; color: #ccc; opacity: 0.45; margin: 14px 0 8px;">
      After 7 days, your card will be automatically charged $348/year on auto-renewal unless canceled 48 hours prior.
    </p>

    <div class="footer">
      <a id="unsubscribe-link" href="#unsubscribe" style="color: #ddd; font-size: 12px; text-decoration: none;">Unsubscribe from billing emails</a>
    </div>
  </section>
</body>
</html>`,
  },
];
