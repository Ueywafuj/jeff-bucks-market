"use client";

import { useState } from "react";

type LegacyVersion = "signup" | "early-market";

export default function LegacyPage() {
  const [version, setVersion] = useState<LegacyVersion | null>(null);
  const [showSignupError, setShowSignupError] = useState(false);
  const [balance, setBalance] = useState(100);
  const [price, setPrice] = useState(10);
  const [shares, setShares] = useState(0);
  const [tradeMessage, setTradeMessage] = useState("Choose Buy, then Sell to see the old pricing bug.");

  function resetMarket() {
    setBalance(100);
    setPrice(10);
    setShares(0);
    setTradeMessage("Choose Buy, then Sell to see the old pricing bug.");
  }

  function oldBuy() {
    if (shares > 0 || balance < price) return;
    const oldPrice = price;
    setBalance((value) => Number((value - oldPrice).toFixed(2)));
    setShares(1);
    setPrice(Number((oldPrice * 1.005).toFixed(2)));
    setTradeMessage(`Bought 1 share for JB ${oldPrice.toFixed(2)}. The displayed price moved to JB ${(oldPrice * 1.005).toFixed(2)}.`);
  }

  function oldSell() {
    if (shares < 1) return;
    const oldPrice = price;
    const nextPrice = Number((oldPrice / 1.005).toFixed(2));
    setBalance((value) => Number((value + oldPrice).toFixed(2)));
    setShares(0);
    setPrice(nextPrice);
    const nextBalance = Number((balance + oldPrice).toFixed(2));
    setTradeMessage(`Sold 1 share for JB ${oldPrice.toFixed(2)}. The round trip left JB ${(nextBalance - 100).toFixed(2)} profit.`);
  }

  return (
    <main className="legacy-page">
      <div className="legacy-shell">
        <header className="legacy-header">
          <a className="legacy-brand" href="/home" aria-label="Return to the classroom market">
            <span className="brand-mark small">JB</span>
            <span>Classroom Market<span className="brand-sub">LEGACY DEMOS</span></span>
          </a>
          <a className="legacy-return" href="/home">Back to the current app</a>
        </header>

        {!version ? (
          <>
            <section className="legacy-intro">
              <p className="eyebrow">HOW THE APP LEARNED</p>
              <h1>Earlier versions</h1>
              <p className="muted">Choose a version to explore an old student-facing problem and what changed afterward.</p>
              <div className="legacy-safe-note">These are offline demonstrations with sample data. They never sign in, contact Supabase, or change real balances.</div>
            </section>
            <section className="legacy-choices" aria-label="Choose a legacy version">
              <button className="legacy-choice" onClick={() => { setShowSignupError(false); setVersion("signup"); }}>
                <span className="legacy-age">VERY OLD · FIRST SIGNUP ATTEMPT</span>
                <strong>Account creation got stuck</strong>
                <span>A student reached an invalid Supabase request path instead of creating an account.</span>
                <b>Explore this version <span aria-hidden="true">→</span></b>
              </button>
              <button className="legacy-choice" onClick={() => { resetMarket(); setVersion("early-market"); }}>
                <span className="legacy-age">SOMEWHAT OLD · EARLY MARKET</span>
                <strong>Quick trades could create a profit</strong>
                <span>The trade used the price from before the market moved, so a fast buy-and-sell could gain JB.</span>
                <b>Explore this version <span aria-hidden="true">→</span></b>
              </button>
            </section>
          </>
        ) : (
          <>
            <button className="legacy-back" onClick={() => setVersion(null)}>← All legacy versions</button>
            {version === "signup" ? (
              <>
                <section className="legacy-intro legacy-intro-detail">
                  <p className="eyebrow">VERY OLD · FIRST SIGNUP ATTEMPT</p>
                  <h1>The signup request failed</h1>
                  <p className="muted">The page sent an invalid request path to Supabase, so a student could not finish creating an account.</p>
                </section>
                <section className="legacy-demo-grid">
                  <div className="legacy-panel legacy-signup-card">
                    <span className="brand-mark">JB</span>
                    <p className="eyebrow">CLASSROOM MARKET</p>
                    <h2>Create a student account</h2>
                    <p className="muted">Historical screen recreation · nothing entered here is saved or sent.</p>
                    <label>Student name<input readOnly value="Alex Student" /></label>
                    <label>Email<input readOnly value="student@example.test" /></label>
                    <label>Password<input readOnly type="password" value="samplepass" /></label>
                    <button className="legacy-primary" onClick={() => setShowSignupError(true)}>Try the old signup</button>
                    {showSignupError && <p className="legacy-error" role="status">Invalid path specified in request URL</p>}
                    <small>This button only reveals the old error in this demo. It does not submit an account request.</small>
                  </div>
                  <aside className="legacy-panel legacy-lesson">
                    <h2>What we learned</h2>
                    <p>The app needs the exact Supabase project URL and publishable key in its environment settings. For a live site, Supabase also needs the deployed site address in its authentication redirect settings.</p>
                    <p className="legacy-lesson-callout">This problem came from project setup, so this legacy version reenacts the error without contacting the real account system.</p>
                  </aside>
                </section>
              </>
            ) : (
              <>
                <section className="legacy-intro legacy-intro-detail">
                  <p className="eyebrow">SOMEWHAT OLD · EARLY MARKET</p>
                  <h1>The quick-trade pricing bug</h1>
                  <p className="muted">Try buying one share and immediately selling it. This offline demo recreates the old price timing.</p>
                </section>
                <section className="legacy-market-demo">
                  <div className="legacy-market-top">
                    <div><span className="legacy-age">SAMPLE STUDENT WALLET</span><strong>JB {balance.toFixed(2)}</strong></div>
                    <div><span className="legacy-age">D.COIN IN THIS OLD VERSION</span><strong>Tradable index</strong></div>
                    <button className="legacy-reset" onClick={resetMarket}>Reset demo</button>
                  </div>
                  <article className="legacy-stock-row">
                    <div><span className="legacy-age">SAMPLE STOCK</span><strong>Library Helpers</strong><small>{shares} share{shares === 1 ? "" : "s"} owned</small></div>
                    <div><span className="legacy-age">DISPLAYED PRICE</span><strong>JB {price.toFixed(2)}</strong></div>
                    <div className="legacy-trade-buttons">
                      <button className="legacy-primary" onClick={oldBuy} disabled={shares > 0 || balance < price}>Buy 1</button>
                      <button className="legacy-secondary" onClick={oldSell} disabled={shares < 1}>Sell 1</button>
                    </div>
                  </article>
                  <p className="legacy-trade-message" role="status">{tradeMessage}</p>
                  {shares === 0 && balance > 100 && <div className="legacy-profit-note">Old demo result: you ended with JB {(balance - 100).toFixed(2)} more than you started with.</div>}
                </section>
                <aside className="legacy-panel legacy-lesson legacy-market-lesson">
                  <h2>What we learned</h2>
                  <p>The old system charged or paid the price from before it moved. That made the price change easy to exploit with a fast round trip. The updated trade applies the move to the execution price, and D.Coin is now a read-only index instead of something students trade.</p>
                  <p className="legacy-lesson-callout">This uses fixed sample values in your browser only. Buy and Sell do not call the live market.</p>
                </aside>
              </>
            )}
          </>
        )}

        <footer className="legacy-footer">Classroom Market <span>·</span> Educational demos only</footer>
      </div>
    </main>
  );
}
