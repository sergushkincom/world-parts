import { ArrowUpRightIcon, BookOpenIcon } from "lucide-react"

const REPO = "https://github.com/sergushkincom/world-parts"

/** GitHub's mark (Octicons, MIT). Lucide no longer ships brand icons. */
function GitHubMark(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" {...props}>
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  )
}

const LINKS = [
  { label: "GitHub", href: REPO, Icon: GitHubMark },
  { label: "README", href: `${REPO}#readme`, Icon: BookOpenIcon },
]

const link =
  "relative after:absolute after:inset-x-0 after:-inset-y-[7px] after:content-[''] flex items-center gap-1 rounded-sm underline-offset-2 hover:text-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"

/** Who made this and where the code is. One thin row under the app, never over it. */
export function SiteFooter() {
  return (
    <footer className="flex h-8 shrink-0 items-center justify-between gap-3 border-t bg-accent px-panel-x text-label text-muted-foreground">
      <p className="truncate max-sm:hidden">MIT licensed · Design prototype</p>
      <nav aria-label="About this project" className="flex items-center gap-4 max-sm:w-full max-sm:justify-between">
        {LINKS.map(({ label, href, Icon }) => (
          <a key={label} href={href} target="_blank" rel="noreferrer" className={link}>
            <Icon aria-hidden className="size-3.5 shrink-0" />
            {label}
          </a>
        ))}
        <a href="https://sergushkin.dev" target="_blank" rel="noreferrer" className={`${link} gap-0.5`}>
          Built by <span className="text-foreground">Denys Sergushkin</span>
          <ArrowUpRightIcon aria-hidden className="size-3" />
        </a>
      </nav>
    </footer>
  )
}
