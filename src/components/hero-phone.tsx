import { CheckCheck, Rocket, Server, Zap } from "lucide-react";

const delay = (ms: number) => ({ animationDelay: `${ms}ms` });

/** Decorative 3D phone showing a bot conversation. Pure CSS so it stays smooth on phones. */
export function HeroPhone() {
  return (
    <div className="scene-3d relative mx-auto h-[440px] w-full max-w-[340px]" aria-hidden="true">
      <span className="orb glow-flare absolute top-6 left-2 size-56 rounded-full" />
      <span className="orb glow-primary absolute right-0 bottom-10 size-52 rounded-full" style={delay(-4000)} />

      <div className="phone-3d absolute top-4 left-1/2 -ml-[105px] h-[410px] w-[210px] rounded-[2.2rem] border border-input bg-background p-2">
        <div className="flex h-full flex-col overflow-hidden rounded-[1.7rem] bg-card">
          <div className="flex items-center gap-2 border-b border-border px-3 py-2.5">
            <span className="grid size-7 place-items-center rounded-full bg-brand text-[10px] font-bold text-primary-foreground">
              SB
            </span>
            <div className="leading-tight">
              <p className="text-[11px] font-bold">Shop Bot</p>
              <p className="text-[9px] text-success">bot · online</p>
            </div>
          </div>
          <div className="flex flex-1 flex-col justify-end gap-2 p-2.5 text-[10.5px] leading-snug">
            <p className="bubble-in ml-auto rounded-2xl rounded-br-sm bg-brand px-2.5 py-1.5 font-medium text-primary-foreground" style={delay(400)}>
              /start
            </p>
            <div className="bubble-in mr-6 rounded-2xl rounded-bl-sm bg-secondary px-2.5 py-1.5" style={delay(1100)}>
              Welcome to your store 👋
              <br />
              What would you like today?
              <div className="mt-1.5 grid grid-cols-2 gap-1">
                <span className="rounded-lg bg-background/70 py-1 text-center font-semibold text-primary">Catalogue</span>
                <span className="rounded-lg bg-background/70 py-1 text-center font-semibold text-primary">My orders</span>
              </div>
            </div>
            <p className="bubble-in ml-auto rounded-2xl rounded-br-sm bg-brand px-2.5 py-1.5 font-medium text-primary-foreground" style={delay(1900)}>
              Show catalogue
            </p>
            <div className="bubble-in mr-4 rounded-2xl rounded-bl-sm bg-secondary px-2.5 py-1.5" style={delay(2700)}>
              Order confirmed
              <span className="mt-0.5 flex items-center gap-1 text-success">
                <CheckCheck className="size-3" /> Payment received
              </span>
            </div>
          </div>
          <div className="m-2 mt-0 rounded-full bg-background/70 px-3 py-1.5 text-[10px] text-muted-foreground">Message…</div>
        </div>

        <span className="chip-3d glass absolute top-14 -left-16 flex items-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-semibold whitespace-nowrap">
          <Rocket className="size-3.5 text-primary" /> We deploy it
        </span>
        <span className="chip-3d glass absolute top-44 -right-20 flex items-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-semibold whitespace-nowrap" style={delay(-1500)}>
          <Server className="size-3.5 text-gold" /> Hosting included
        </span>
        <span className="chip-3d glass absolute bottom-10 -left-12 flex items-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-semibold whitespace-nowrap" style={delay(-3000)}>
          <Zap className="size-3.5 text-success" /> Always updated
        </span>
      </div>
    </div>
  );
}
