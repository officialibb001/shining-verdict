import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, CircleAlert, Link2, LogOut, Vote } from "lucide-react";
import type { Address, Hash } from "viem";
import { CampusBallotAbi, ShiningVerdict32edAbi, ShiningVerdict32edAddress } from "./contracts";
import { RefreshButton } from "./components/ui/refresh-button";
import { chain, publicClient, writeContract } from "./lib/chain";
import { useRead, useTx } from "./lib/hooks";
import { useWallet } from "./lib/useWallet";
import { shortAddress } from "./lib/utils";
import { NAME, OPTIONS, QUESTION } from "./poll/copy";

const id = 1n;
const factory = ShiningVerdict32edAddress[chain.id];
const deadlineFormat = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Africa/Lagos" });

function useBallot() {
  return useRead(async () => {
    if (!factory) throw new Error("The ballot has not been published.");
    const address = await publicClient.readContract({ address: factory, abi: ShiningVerdict32edAbi, functionName: "ballot", authorizationList: undefined });
    const contract = { address, abi: CampusBallotAbi, authorizationList: undefined } as const;
    const [poll, counts] = await Promise.all([
      publicClient.readContract({ ...contract, functionName: "getPoll", args: [id] }),
      publicClient.readContract({ ...contract, functionName: "results", args: [id] }),
    ]);
    if (poll.choices !== OPTIONS.length || counts.length !== OPTIONS.length) throw new Error("The ballot choices could not be verified.");
    return { address, poll, counts };
  }, [factory], Boolean(factory));
}

function Share() {
  const [message, setMessage] = useState("");
  async function share() {
    const url = new URL(window.location.href);
    url.hash = "";
    try {
      if (navigator.share) {
        await navigator.share({ title: NAME, url: url.href });
      } else {
        await navigator.clipboard.writeText(url.href);
        setMessage("Link copied");
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      setMessage("Copy the link from your address bar.");
    }
  }
  return <div className="share">
    <button type="button" className="quiet" onClick={share}><Link2 size={16} aria-hidden /> Share poll</button>
    <span role="status">{message}</span>
  </div>;
}

function Results({ read, closed }: { read: ReturnType<typeof useBallot>; closed: boolean }) {
  const counts = read.data?.counts;
  const total = counts?.reduce((sum, count) => sum + count, 0n) ?? 0n;
  const pct = (count: bigint) => total ? Number((count * 100n + total / 2n) / total) : 0;
  return <section className="results" aria-labelledby="results-title">
    <header className="result-head">
      <div><div className="live"><i /> {closed ? "Final tally" : "Live on Celo"}</div><h2 id="results-title">{closed ? "Final results" : "Live results"}</h2></div>
      {factory && <RefreshButton label="Refresh results" read={read} className="poll-refresh" />}
    </header>
    {read.error && <p role="alert" className="issue"><CircleAlert size={16} aria-hidden /> Couldn’t load the tally. Use Refresh results to try again.</p>}
    {counts ? <>
      <p className="total" data-testid="vote-total">{total.toLocaleString()} {total === 1n ? "vote" : "votes"} recorded</p>
      {total === 0n && <p className="result-note">No ballots in the box yet.</p>}
      <ul className="tally">
        {OPTIONS.map((option, index) => <li key={option}>
          <div><span>{option}</span><strong>{pct(counts[index])}%</strong></div>
          <div className="track" aria-hidden><div style={{ width: pct(counts[index]) + "%" }} /></div>
          <span className="sr-only">{counts[index].toLocaleString()} {counts[index] === 1n ? "vote" : "votes"}</span>
        </li>)}
      </ul>
    </> : !read.error && <p role="status" className="result-note">{factory ? "Loading the tally…" : "The tally will appear when the poll is published."}</p>}
  </section>;
}

function Ballot({ address, closed, readOnly, wallet }: { address?: Address; closed: boolean; readOnly: boolean; wallet: ReturnType<typeof useWallet> }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [confirmed, setConfirmed] = useState<{ choice: number; hash: Hash }>();
  const [choosing, setChoosing] = useState(false);
  const review = useRef<HTMLDialogElement>(null);
  const reviewTrigger = useRef<HTMLButtonElement>(null);
  const votedNotice = useRef<HTMLHeadingElement>(null);
  const lock = useRef(false);
  const tx = useTx();
  const account = wallet.account;
  const choice = useRead(async () => {
    if (!address || !account) throw new Error("Connect your wallet to check your ballot.");
    const saved = await publicClient.readContract({ address, abi: CampusBallotAbi, functionName: "choiceOf", args: [id, account], authorizationList: undefined });
    return Number(saved);
  }, [address, account], Boolean(address && account));
  const recorded = confirmed?.choice ?? (choice.data !== undefined && choice.data >= 0 ? choice.data : undefined);
  const ready = Boolean(address && wallet.onRightNetwork && choice.data === -1 && !choice.error && !readOnly && !closed && !tx.pending);

  useEffect(() => {
    const dialog = review.current;
    if (choosing && dialog && !dialog.open) dialog.showModal();
    if (!choosing && dialog?.open) dialog.close();
  }, [choosing]);

  useEffect(() => {
    if (confirmed) votedNotice.current?.focus();
  }, [confirmed]);

  async function cast() {
    if (!address || !ready || selected === null || lock.current) return;
    lock.current = true;
    setChoosing(false);
    try {
      const receipt = await tx.run(() => writeContract({
        address, abi: CampusBallotAbi, functionName: "vote", args: [id, selected],
      }));
      if (receipt) setConfirmed({ choice: selected, hash: receipt.transactionHash });
    } finally {
      lock.current = false;
    }
  }

  if (recorded !== undefined) {
    const explorer = chain.blockExplorers?.default.url;
    return <section className="receipt" aria-label="Ballot receipt">
      <span className="stamp" aria-hidden><Check size={26} strokeWidth={2.5} /></span>
      <div><h2 ref={votedNotice} tabIndex={-1}>Vote recorded</h2>
        <p>Your ballot for <strong>{OPTIONS[recorded]}</strong> is on Celo.</p></div>
      {confirmed && explorer && <a className="quiet" href={explorer + "/tx/" + confirmed.hash} target="_blank" rel="noreferrer">View receipt <ArrowUpRight size={16} aria-hidden /></a>}
    </section>;
  }

  return <section className="ballot" aria-labelledby="ballot-title">
    <form onSubmit={(event) => { event.preventDefault(); if (selected !== null && ready) { tx.reset(); setChoosing(true); } }}>
      <fieldset disabled={closed || tx.pending}>
        <legend id="ballot-title">Your ballot</legend>
        {OPTIONS.map((label, index) => <label className="option" key={label} htmlFor={"pick-" + index}>
          <input id={"pick-" + index} type="radio" name="choice" checked={selected === index} onChange={() => setSelected(index)} />
          <span className="option-letter" aria-hidden>{String.fromCharCode(65 + index)}</span>
          <span>{label}</span>
          <span className="option-dot" aria-hidden />
        </label>)}
      </fieldset>
      {!factory ? <p className="helper">This ballot opens when it’s published.</p>
        : closed ? <p className="helper">Voting has closed. You can still see the final tally.</p>
        : readOnly ? <p className="helper">Voting is paused while we check the ballot. Use Refresh results to retry.</p>
        : !account ? <button className="primary" type="button" disabled={wallet.connecting} onClick={() => void wallet.connect()}>{wallet.connecting ? "Connecting…" : "Connect wallet"}</button>
        : wallet.wrongNetwork ? <div className="network">
          <p role="status">Your wallet is on another network.</p>
          <button type="button" className="primary" onClick={() => void wallet.switchNetwork()}>Switch to {wallet.networkName}</button>
        </div>
        : choice.error ? <button type="button" className="primary" onClick={() => void choice.refresh()}>Retry wallet check</button>
        : <button ref={reviewTrigger} className="primary" type="submit" disabled={selected === null || !ready}>
          {tx.pending ? "Waiting for confirmation…" : !wallet.onRightNetwork || !address || choice.loading ? "Checking your ballot…" : "Review vote"}
        </button>}
      {tx.pending && <p className="helper" role="status">Approve the vote in your wallet. Your choice is final once Celo confirms it.</p>}
      {(wallet.error || choice.error || tx.error) && <p className="issue" role="alert"><CircleAlert size={16} aria-hidden /> {tx.error || (choice.error ? "Couldn’t check whether this wallet has voted." : wallet.error)}</p>}
    </form>
    <dialog ref={review} className="review" aria-labelledby="review-title" onClose={() => {
      setChoosing(false);
      reviewTrigger.current?.focus();
    }}>
      <h2 id="review-title">Confirm your vote</h2>
      <p>You picked <strong>{selected === null ? "" : OPTIONS[selected]}</strong>. Your wallet will show the network fee before you sign. One vote per wallet. Votes are public and final.</p>
      <div className="review-actions">
        <button className="quiet" type="button" onClick={() => setChoosing(false)}>Go back</button>
        <button className="primary" type="button" onClick={() => void cast()} disabled={!ready}>Confirm vote</button>
      </div>
    </dialog>
  </section>;
}

export default function App() {
  const wallet = useWallet();
  const read = useBallot();
  const ballot = read.data;
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!ballot) return;
    const remaining = Number(ballot.poll.endsAt) * 1000 - Date.now();
    if (remaining < 0) return;
    const timer = window.setTimeout(() => setNow(Date.now()), remaining + 50);
    return () => window.clearTimeout(timer);
  }, [ballot]);
  const closed = Boolean(ballot && Number(ballot.poll.endsAt) * 1000 <= now);
  return <div className="poll">
    <header className="masthead">
      <div className="brand"><span className="mark"><Vote size={22} aria-hidden /></span>{NAME}</div>
      {wallet.account
        ? <div className="account"><span>{shortAddress(wallet.account)}</span><button type="button" className="quiet" aria-label="Disconnect wallet" onClick={() => void wallet.disconnect()}><LogOut size={16} aria-hidden /></button></div>
        : <Share />}
    </header>
    <main className="poll-main">
      <div className="poll-heading">
        <p className="bulletin">Class rep’s ballot</p>
        <h1>{ballot?.poll.question ?? QUESTION}</h1>
        <p className="intro">Before the class group chat goes another 80 messages, pick a spot for the read.</p>
        <div className="poll-meta">
          <span>{closed ? "Closed" : "One vote per wallet"}</span>
          {ballot && !closed && <time dateTime={new Date(Number(ballot.poll.endsAt) * 1000).toISOString()}>Closes {deadlineFormat.format(Number(ballot.poll.endsAt) * 1000)} WAT</time>}
        </div>
      </div>
      <div className="poll-columns">
        <Ballot key={(ballot?.address ?? "unpublished") + ":" + (wallet.account ?? "guest")} address={ballot?.address} closed={closed} readOnly={Boolean(read.error)} wallet={wallet} />
        <Results read={read} closed={closed} />
      </div>
    </main>
    <footer className="poll-footer"><span data-testid="ballot-disclosure">Votes are public and final.</span>{wallet.account && <Share />}</footer>
  </div>;
}
