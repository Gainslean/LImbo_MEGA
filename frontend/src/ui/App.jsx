import React, { useEffect, useMemo, useState } from "react";
import { ethers } from "ethers";
import addresses from "../contract-addresses.json";
import BunnyField from "./BunnyField";

const CHAIN_ID_HEX = "0x18C6"; // MegaETH testnet (6342)

function isValidAmount(v) {
  if (!v) return false;
  const n = Number(v);
  if (!isFinite(n) || n <= 0) return false;
  try { ethers.utils.parseEther(String(v)); return true; } catch { return false; }
}

async function switchOrAddMegaETH(ethereum) {
  try {
    await ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_ID_HEX }] });
  } catch (e) {
    if (e.code === 4902) {
      await ethereum.request({
        method: "wallet_addEthereumChain",
        params: [{
          chainId: CHAIN_ID_HEX,
          chainName: "MegaETH Testnet",
          nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
          rpcUrls: ["https://carrot.megaeth.com/rpc"],
          blockExplorerUrls: ["https://megaexplorer.xyz/"],
        }],
      });
    } else { throw e; }
  }
}

import LimboAbi from "../abi/LimboMain.json";
import ERC20Abi from "../abi/ERC20.json";

export default function App() {
  const [signer, setSigner] = useState(null);
  const [address, setAddress] = useState("");
  const [busy, setBusy] = useState(false);
  const [networkOk, setNetworkOk] = useState(false);

  const [balances, setBalances] = useState({ eth: "0", leth: "0", debt: "0", avail: "0" });

  const [dep, setDep] = useState("");
  const [wd, setWd] = useState("");
  const [brw, setBrw] = useState("");
  const [rep, setRep] = useState("");

  // ui FX
  const [fx, setFx] = useState(null); // { type: "success"|"error", key: number }
  const fireFx = (type) => { setFx({ type, key: Date.now() }); setTimeout(()=>setFx(null), 1200); };

  const limbo = useMemo(() => (signer ? new ethers.Contract(addresses.LIMBO, LimboAbi, signer) : null), [signer]);
  const leth  = useMemo(() => (signer ? new ethers.Contract(addresses.LETH,  ERC20Abi, signer) : null), [signer]);
  const lusdt = useMemo(() => (signer ? new ethers.Contract(addresses.LUSDT, ERC20Abi, signer) : null), [signer]);

  const connect = async () => {
    if (!window.ethereum) { alert("Please install MetaMask or Rabby."); return; }
    try {
      const provider = new ethers.providers.Web3Provider(window.ethereum, "any");
      await provider.send("eth_requestAccounts", []);
      const s = provider.getSigner();
      const addr = await s.getAddress();
      setSigner(s); setAddress(addr);
      await switchOrAddMegaETH(window.ethereum);
      const chainId = await window.ethereum.request({ method: "eth_chainId" });
      setNetworkOk(chainId?.toLowerCase() === CHAIN_ID_HEX.toLowerCase());
    } catch (e) { console.error(e); alert(e?.message ?? "Connection failed."); }
  };

  const refresh = async () => {
    if (!signer || !limbo) return;
    try {
      const [eth, le, db, av] = await Promise.all([
        signer.getBalance(), leth.balanceOf(address),
        limbo.getCurrentDebt(address), limbo.getAvailableToBorrow(address)
      ]);
      setBalances({
        eth: ethers.utils.formatEther(eth),
        leth: ethers.utils.formatEther(le),
        debt: ethers.utils.formatEther(db),
        avail: ethers.utils.formatEther(av),
      });
    } catch (e) { console.error(e); alert(e?.message ?? "Failed to fetch balances."); }
  };

  useEffect(() => { if (signer) refresh(); /* eslint-disable-next-line */ }, [signer]);

  // -------- Max helpers --------
  const maxBorrow = () => setBrw(String(Math.max(0, Number(balances.avail || "0"))));
  const maxRepay  = () => setRep(String(Math.max(0, Number(balances.debt  || "0"))));
  // withdraw: keep 75% collateralization => x <= coll - debt/0.75
  const computeMaxWithdraw = () => {
    const coll = Math.max(0, Number(balances.leth || "0"));
    const debt = Math.max(0, Number(balances.debt || "0"));
    const minCollateralToKeep = debt / 0.75;
    const x = Math.max(0, coll - minCollateralToKeep);
    const capped = Math.min(coll, x);
    return Number.isFinite(capped) ? capped : 0;
  };
  const maxWithdraw = () => setWd(computeMaxWithdraw().toString());

  // -------- tx helpers with gasLimit fallback --------
  async function trySend(callFn, normalArgs = {}, fallbackArgs = {}) {
    try {
      return await callFn(normalArgs);
    } catch (e) {
      // if estimation failed - retry with gasLimit
      const code = e?.code || e?.error?.code;
      const msg  = (e?.reason || e?.data?.message || e?.message || "").toString();
      const needRetry =
        code === "UNPREDICTABLE_GAS_LIMIT" ||
        msg.includes("gas required exceeds") ||
        msg.includes("cannot estimate") ||
        msg.includes("execution reverted") ||
        msg.includes("failed to estimate gas") ||
        msg.includes("estimateGas");

      if (needRetry) {
        try {
          return await callFn({ ...normalArgs, gasLimit: 500000, ...fallbackArgs });
        } catch (e2) { throw e2; }
      }
      throw e;
    }
  }

  // -------- actions + button FX --------
  const deposit = async () => {
    if (!isValidAmount(dep) || !limbo) return;
    setBusy(true); document.getElementById("btn-deposit")?.classList.add("btn-busy");
    try {
      const tx = await trySend((args) => limbo.deposit({ value: ethers.utils.parseEther(dep), ...args }));
      await tx.wait(); setDep(""); await refresh(); fireFx("success");
      document.getElementById("btn-deposit")?.classList.add("btn-success");
    } catch (e) {
      console.error(e); alert(e?.error?.message ?? e?.message ?? "Transaction failed."); fireFx("error");
      document.getElementById("btn-deposit")?.classList.add("btn-error");
    } finally {
      setBusy(false);
      setTimeout(() => document.getElementById("btn-deposit")?.classList.remove("btn-busy","btn-success","btn-error"), 900);
    }
  };

  const withdraw = async () => {
    if (!isValidAmount(wd) || !limbo) return;
    setBusy(true); document.getElementById("btn-withdraw")?.classList.add("btn-busy");
    try {
      const tx = await trySend((args) => limbo.withdraw(ethers.utils.parseEther(wd), args), {}, { });
      await tx.wait(); setWd(""); await refresh(); fireFx("success");
      document.getElementById("btn-withdraw")?.classList.add("btn-success");
    } catch (e) {
      console.error(e); alert(e?.error?.message ?? e?.message ?? "Transaction failed."); fireFx("error");
      document.getElementById("btn-withdraw")?.classList.add("btn-error");
    } finally {
      setBusy(false);
      setTimeout(() => document.getElementById("btn-withdraw")?.classList.remove("btn-busy","btn-success","btn-error"), 900);
    }
  };

  const borrow = async () => {
    if (!isValidAmount(brw) || !limbo) return;
    setBusy(true); document.getElementById("btn-borrow")?.classList.add("btn-busy");
    try {
      const tx = await trySend((args) => limbo.borrow(ethers.utils.parseEther(brw), args));
      await tx.wait(); setBrw(""); await refresh(); fireFx("success");
      document.getElementById("btn-borrow")?.classList.add("btn-success");
    } catch (e) {
      console.error(e); alert(e?.error?.message ?? e?.message ?? "Transaction failed."); fireFx("error");
      document.getElementById("btn-borrow")?.classList.add("btn-error");
    } finally {
      setBusy(false);
      setTimeout(() => document.getElementById("btn-borrow")?.classList.remove("btn-busy","btn-success","btn-error"), 900);
    }
  };

  const repay = async () => {
    if (!isValidAmount(rep) || !limbo) return;
    setBusy(true); document.getElementById("btn-repay")?.classList.add("btn-busy");
    try {
      const amt = ethers.utils.parseEther(rep);
      const al = await lusdt.allowance(address, addresses.LIMBO);
      if (al.lt(amt)) { const ap = await lusdt.approve(addresses.LIMBO, amt); await ap.wait(); }
      const tx = await trySend((args) => limbo.repay(amt, args));
      await tx.wait(); setRep(""); await refresh(); fireFx("success");
      document.getElementById("btn-repay")?.classList.add("btn-success");
    } catch (e) {
      console.error(e); alert(e?.error?.message ?? e?.message ?? "Transaction failed."); fireFx("error");
      document.getElementById("btn-repay")?.classList.add("btn-error");
    } finally {
      setBusy(false);
      setTimeout(() => document.getElementById("btn-repay")?.classList.remove("btn-busy","btn-success","btn-error"), 900);
    }
  };

  return (
    <div>
      <BunnyField count={30} />

      {/* confetti / error ping */}
      {fx?.type === "success" && <div key={fx.key} className="fx fx-confetti" />}
      {fx?.type === "error"   && <div key={fx.key} className="fx fx-error" />}

      <div className="header">
        <div className="brand">
          <img className="logo" src="https://raw.githubusercontent.com/twitter/twemoji/master/assets/72x72/1f430.png" alt="bunny" />
          <div>
            <div style={{ fontWeight: 800 }}>Limbo</div>
            <div className="stat">Bunny DeFi on MegaETH</div>
          </div>
        </div>
        <button onClick={connect}>
          {address ? `${address.slice(0, 6)}...${address.slice(-4)}` : "Connect Wallet"}
        </button>
      </div>

      {!networkOk && address && (
        <div className="warn">Not on MegaETH (6342). Click "Connect Wallet" again to switch the network.</div>
      )}

      <div className="container">
        {/* STATS */}
        <div className="card">
          <h1>Simple deposit & loans</h1>
          <div className="stat">Deposit ETH -> get LETH 1:1. Use LETH as collateral to borrow LUSDT. Debt grows at 5% APR (simple).</div>
          <div className="hr" />
          <h2>Your stats</h2>
          <div className="stat">ETH in wallet: <b>{Number(balances.eth).toFixed(4)}</b></div>
          <div className="stat">LETH (collateral): <b>{Number(balances.leth).toFixed(4)}</b></div>
          <div className="stat">Debt (LUSDT): <b>{Number(balances.debt).toFixed(4)}</b></div>
          <div className="stat">Borrowable: <b>{Number(balances.avail).toFixed(4)}</b></div>
          <div style={{ marginTop: 8 }}><span className="badge">Network: MegaETH Testnet</span></div>
        </div>

        {/* DEPOSIT */}
        <div className="card">
          <h2>Deposit ETH -> LETH</h2>
          <label>Amount (ETH)</label>
          <div className="row">
            <input type="number" min="0" step="any" value={dep} onChange={(e)=>setDep(e.target.value)} placeholder="e.g. 0.1" />
          </div>
          <div className="row gap">
            <button id="btn-deposit" disabled={busy || !isValidAmount(dep)} onClick={deposit}>Deposit</button>
          </div>
        </div>

        {/* WITHDRAW */}
        <div className="card">
          <h2>Withdraw ETH</h2>
          <label>Amount (ETH)</label>
          <div className="row">
            <input type="number" min="0" step="any" value={wd} onChange={(e)=>setWd(e.target.value)} placeholder="Withdraw amount" />
            <button className="maxbtn" onClick={maxWithdraw} type="button">Max</button>
          </div>
          <div className="stat" style={{ marginTop: 6 }}>Max withdraw now: <b>{computeMaxWithdraw().toFixed(6)}</b> ETH</div>
          <div className="row gap">
            <button id="btn-withdraw" disabled={busy || !isValidAmount(wd)} onClick={withdraw} style={{ background: "#f43f5e", color: "#fff" }}>
              Withdraw
            </button>
          </div>
        </div>

        {/* BORROW */}
        <div className="card">
          <h2>Borrow LUSDT</h2>
          <label>Amount (LUSDT)</label>
          <div className="row">
            <input type="number" min="0" step="any" value={brw} onChange={(e)=>setBrw(e.target.value)} placeholder="How much to borrow" />
            <button className="maxbtn" onClick={maxBorrow} type="button">Max</button>
          </div>
          <div className="stat" style={{ marginTop: 6 }}>Borrowable: <b>{Number(balances.avail).toFixed(6)}</b> LUSDT</div>
          <div className="row gap">
            <button id="btn-borrow" disabled={busy || !isValidAmount(brw)} onClick={borrow}>Borrow</button>
          </div>
        </div>

        {/* REPAY */}
        <div className="card">
          <h2>Repay LUSDT</h2>
          <label>Amount (LUSDT)</label>
          <div className="row">
            <input type="number" min="0" step="any" value={rep} onChange={(e)=>setRep(e.target.value)} placeholder="Repay amount" />
            <button className="maxbtn" onClick={maxRepay} type="button">Max</button>
          </div>
          <div className="stat" style={{ marginTop: 6 }}>Current debt: <b>{Number(balances.debt).toFixed(6)}</b> LUSDT</div>
          <div className="row gap">
            <button id="btn-repay" disabled={busy || !isValidAmount(rep)} onClick={repay} style={{ background: "#3b82f6", color: "#fff" }}>
              Repay
            </button>
          </div>
        </div>

        <div className="footer">Limbo - MegaETH Testnet - Debt APR: 5% - Demo project</div>
      </div>
    </div>
  );
}
