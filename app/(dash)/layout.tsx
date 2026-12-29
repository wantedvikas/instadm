import { redirect } from "next/navigation";
import { logout } from "../actions";
import { loadProfile } from "../data";
import { ConnectButton, SubmitButton } from "../Forms";
import { Icon } from "../icons";
import { Nav } from "../Nav";
import { num } from "../ui";
import { isLoggedIn } from "@/lib/session";
import { getAccount } from "@/lib/store";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  if (!(await isLoggedIn())) redirect("/login");

  const account = await getAccount();
  if (!account) {
    return (
      <main className="center">
        <div className="panel narrow">
          <h1>Connect Instagram</h1>
          <p className="muted">Reads the account behind IG_ACCESS_TOKEN and subscribes it to webhooks.</p>
          <ConnectButton label="Connect Instagram" />
        </div>
      </main>
    );
  }

  const profile = await loadProfile(account.igId);

  return (
    <div className="shell">
      <aside className="sidebar">
        <a href={`https://instagram.com/${account.username}`} target="_blank" rel="noreferrer" className="account">
          <span className="logo"><Icon name="send" size={16} /></span>
          <span className="cell-text">
            <b>@{account.username}</b>
            <small>{profile?.followers_count !== undefined ? `${num(profile.followers_count)} followers` : "Connected"}</small>
          </span>
        </a>
        <Nav />
        <div className="side-foot">
          <ConnectButton label="Reconnect" subtle />
          <form action={logout}>
            <SubmitButton className="nav" pendingText="Logging out…">
              <Icon name="logout" />
              Log out
            </SubmitButton>
          </form>
        </div>
      </aside>
      <main className="content">{children}</main>
    </div>
  );
}
