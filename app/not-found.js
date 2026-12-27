import Link from "next/link";

/* Any address the site does not have. Without this file Next serves its own
   404, a bare screen in the system's colours with no link back. GitHub Pages
   serves the same page: the export writes it as out/404.html. */
export const metadata = {
  title: "Page not found — Album Of The Day Club",
  description: "There is no page at this address.",
};

export default function NotFound() {
  return (
    <main
      style={{
        maxWidth: 520,
        margin: "80px auto",
        padding: "0 20px",
        textAlign: "center",
      }}
    >
      <div className="panel">
        <div className="panel-header">
          <h1 className="panel-title">💿 No such track</h1>
        </div>
        <div className="panel-body">
          <p>
            There&apos;s no page at this address. The link may be old, or have a
            typo in it.
          </p>
          <Link href="/" prefetch={false} className="listen-btn">
            ▶ Go to today&apos;s album
          </Link>
        </div>
      </div>
    </main>
  );
}
