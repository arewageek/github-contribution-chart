/**
 * The landing "playground" served at `/`. A clean, dependency-free page that
 * lets you dial in options and see a live preview + copyable embed snippet.
 * `origin` is injected so the generated URLs point at this deployment.
 */
import { THEME_NAMES } from "./themes";

export function renderLanding(origin: string): string {
  const themeOptions = THEME_NAMES.map(
    (n) =>
      `<option value="${n}"${n === "light" ? " selected" : ""}>${n.replace(/_/g, " ")}</option>`,
  ).join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<title>GitHub Contribution Chart</title>
<link rel="icon" href="/favicon.svg"/>
<meta name="description" content="Embeddable SVG line chart of a GitHub user's contribution activity, for profile READMEs."/>
<style>
  *{box-sizing:border-box}
  :root{
    --bg:#0d1117;--bg2:#010409;--card:#161b22;--card2:#0d1117;--border:#30363d;
    --text:#e6edf3;--muted:#8b949e;--accent:#39d353;--accent2:#2ea043;--input:#0d1117;--focus:#388bfd;
    --radius:14px;--mono:ui-monospace,SFMono-Regular,"SF Mono",Menlo,Consolas,monospace;
    --sans:-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;
  }
  @media (prefers-color-scheme: light){
    :root{--bg:#f6f8fa;--bg2:#fff;--card:#fff;--card2:#f6f8fa;--border:#d0d7de;
      --text:#1f2328;--muted:#636c76;--accent:#2da44e;--accent2:#2c974b;--input:#fff;}
  }
  html,body{margin:0}
  body{background:radial-gradient(1200px 600px at 50% -10%,rgba(57,211,83,.08),transparent 60%),var(--bg);
    color:var(--text);font-family:var(--sans);line-height:1.5;-webkit-font-smoothing:antialiased;}
  .wrap{max-width:1000px;margin:0 auto;padding:40px 20px 72px}
  header{text-align:center;margin-bottom:32px}
  .logo{display:inline-flex;align-items:center;gap:10px;font-weight:700;font-size:26px;letter-spacing:-.02em}
  .logo svg{display:block}
  header p{color:var(--muted);margin:10px auto 0;max-width:52ch}
  .grid{display:grid;grid-template-columns:340px 1fr;gap:20px;align-items:start}
  @media (max-width:820px){.grid{grid-template-columns:1fr}}
  .card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius);padding:20px}
  .card h2{font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted);margin:0 0 16px}
  label{display:block;font-size:12px;color:var(--muted);margin:0 0 6px}
  input[type=text],select,input[type=number]{width:100%;background:var(--input);color:var(--text);
    border:1px solid var(--border);border-radius:9px;padding:9px 11px;font:inherit;font-size:14px}
  input:focus,select:focus{outline:2px solid var(--focus);outline-offset:1px;border-color:transparent}
  .field{margin-bottom:14px}
  .row{display:grid;grid-template-columns:1fr 1fr;gap:12px}
  .colorline{display:flex;align-items:center;gap:8px}
  .colorline input[type=color]{width:38px;height:34px;padding:0;border:1px solid var(--border);border-radius:8px;background:var(--input)}
  .colorline label{margin:0;flex:1;color:var(--text);font-size:13px;display:flex;align-items:center;gap:7px;cursor:pointer}
  .chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
  .chip{display:inline-flex;align-items:center;gap:7px;background:var(--card2);border:1px solid var(--border);
    border-radius:999px;padding:7px 12px;font-size:13px;cursor:pointer;user-select:none}
  .chip input{accent-color:var(--accent);margin:0}
  details{margin-top:6px}
  summary{cursor:pointer;color:var(--muted);font-size:13px;padding:6px 0}
  .preview{display:flex;align-items:center;justify-content:center;padding:26px;border-radius:12px;
    background:
      linear-gradient(45deg,rgba(127,127,127,.08) 25%,transparent 25%,transparent 75%,rgba(127,127,127,.08) 75%),
      linear-gradient(45deg,rgba(127,127,127,.08) 25%,transparent 25%,transparent 75%,rgba(127,127,127,.08) 75%),var(--card2);
    background-size:20px 20px;background-position:0 0,10px 10px;min-height:230px;margin-bottom:18px}
  .preview img{max-width:100%;height:auto;border-radius:8px;filter:drop-shadow(0 8px 24px rgba(0,0,0,.25))}
  .snip{margin-bottom:14px}
  .snip .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
  .snip textarea,.snip input{width:100%;background:var(--bg2);color:var(--text);border:1px solid var(--border);
    border-radius:9px;padding:10px 12px;font-family:var(--mono);font-size:12.5px;resize:vertical}
  .snip textarea{min-height:52px}
  .copy{background:var(--accent2);color:#fff;border:0;border-radius:8px;padding:6px 12px;font:inherit;
    font-size:12px;font-weight:600;cursor:pointer}
  .copy:hover{filter:brightness(1.08)}
  footer{color:var(--muted);font-size:12.5px;text-align:center;margin-top:34px;line-height:1.7}
  code{font-family:var(--mono);background:var(--card2);border:1px solid var(--border);border-radius:6px;padding:1px 6px;font-size:12px}
  a{color:var(--accent)}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="logo">
      <svg width="30" height="30" viewBox="0 0 16 16" aria-hidden="true"><rect width="16" height="16" rx="4" fill="#0d1117"/><path d="M2 11 L6 7 L9 9 L14 3" fill="none" stroke="#39d353" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>
      Contribution Chart
    </div>
    <p>A clean, embeddable line chart of any GitHub user's contribution activity — drop it in your profile README and customize the theme right in the URL.</p>
  </header>

  <div class="grid">
    <section class="card">
      <h2>Customize</h2>
      <div class="field">
        <label for="username">GitHub username</label>
        <input type="text" id="username" value="arewageek" autocomplete="off" spellcheck="false"/>
      </div>
      <div class="field row">
        <div>
          <label for="theme">Theme</label>
          <select id="theme">${themeOptions}</select>
        </div>
        <div>
          <label for="range">Time range</label>
          <select id="range">
            <option value="7d">Last 7 days</option>
            <option value="1m">Last 1 month</option>
            <option value="1y" selected>Last 1 year</option>
            <option value="all">All time</option>
          </select>
        </div>
      </div>

      <div class="field colorline">
        <input type="color" id="line_color" value="#2ea043"/>
        <label for="line_on"><input type="checkbox" id="line_on"/> Custom line color</label>
      </div>
      <div class="field colorline">
        <input type="color" id="bg_color" value="#0d1117"/>
        <label for="bg_on"><input type="checkbox" id="bg_on"/> Custom background</label>
      </div>

      <div class="field">
        <label>Options</label>
        <div class="chips">
          <label class="chip"><input type="checkbox" id="area" checked/> area fill</label>
          <label class="chip"><input type="checkbox" id="grid" checked/> gridlines</label>
          <label class="chip"><input type="checkbox" id="smooth" checked/> smooth</label>
          <label class="chip"><input type="checkbox" id="animations" checked/> animate</label>
          <label class="chip"><input type="checkbox" id="hide_border"/> no border</label>
        </div>
      </div>

      <details>
        <summary>Advanced sizing</summary>
        <div class="row" style="margin-top:10px">
          <div><label for="width">Width</label><input type="number" id="width" value="800" min="200" max="1000"/></div>
          <div><label for="height">Height</label><input type="number" id="height" value="320" min="120" max="600"/></div>
        </div>
        <div class="row" style="margin-top:10px">
          <div><label for="radius">Corner radius</label><input type="number" id="radius" value="10" min="0" max="40"/></div>
          <div><label for="line_width">Line width</label><input type="number" id="line_width" value="2.2" min="0.5" max="8" step="0.1"/></div>
        </div>
      </details>
    </section>

    <section class="card">
      <h2>Live preview</h2>
      <div class="preview"><img id="preview" alt="Live chart preview"/></div>

      <div class="snip">
        <div class="top"><label style="margin:0">Markdown — paste into your README</label><button class="copy" onclick="copy('out-md',this)">Copy</button></div>
        <textarea id="out-md" readonly spellcheck="false"></textarea>
      </div>
      <div class="snip">
        <div class="top"><label style="margin:0">Image URL</label><button class="copy" onclick="copy('out-url',this)">Copy</button></div>
        <input id="out-url" readonly spellcheck="false"/>
      </div>
    </section>
  </div>

  <footer>
    <div style="margin-bottom: 12px;">
      Data comes from GitHub's public contributions — no login required.<br/>
      Endpoint: <code>https://gitchart.arewa.live/api/chart?username=USERNAME</code>
    </div>
    <a href="https://github.com/arewageek/github-contribution-chart" target="_blank" style="text-decoration: none; color: var(--muted); display: inline-flex; align-items: center; gap: 6px; font-weight: 500;">
      <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path fill-rule="evenodd" d="M8 .25a.75.75 0 01.673.418l1.882 3.815 4.21.612a.75.75 0 01.416 1.279l-3.046 2.97.719 4.192a.75.75 0 01-1.088.791L8 12.347l-3.766 1.98a.75.75 0 01-1.088-.79l.72-4.194L.818 6.374a.75.75 0 01.416-1.28l4.21-.611L7.327.668A.75.75 0 018 .25z"></path></svg>
      Star on GitHub
    </a>
  </footer>
</div>

<script>
var ORIGIN = ${JSON.stringify(origin)};
function $(id){return document.getElementById(id);}
function numParam(p,id,def){var v=parseFloat($(id).value);if(!isNaN(v)&&v!==def)p.set(id,String(v));}
function build(){
  var u=($('username').value||'').trim()||'arewageek';
  var p=new URLSearchParams();
  p.set('username',u);
  var theme=$('theme').value; if(theme&&theme!=='light')p.set('theme',theme);
  var range=$('range').value; if(range!=='1y')p.set('range',range);
  if($('line_on').checked)p.set('color',$('line_color').value.replace('#',''));
  if($('bg_on').checked)p.set('bg_color',$('bg_color').value.replace('#',''));
  if(!$('area').checked)p.set('area','false');
  if(!$('grid').checked)p.set('grid','false');
  if(!$('smooth').checked)p.set('smooth','false');
  if(!$('animations').checked)p.set('animations','false');
  if($('hide_border').checked)p.set('hide_border','true');
  numParam(p,'width',800);numParam(p,'height',320);numParam(p,'radius',10);numParam(p,'line_width',2.2);
  var url=ORIGIN+'/api/chart?'+p.toString();
  $('preview').src=url;
  $('out-url').value=url;
  $('out-md').value='[![GitHub activity]('+url+')](https://github.com/arewageek/github-contribution-chart)';
}
function copy(id,btn){
  var v=$(id).value;
  function done(){var t=btn.textContent;btn.textContent='Copied!';setTimeout(function(){btn.textContent=t;},1200);}
  if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(v).then(done,function(){});}
  else{$(id).select();try{document.execCommand('copy');done();}catch(e){}}
}
document.addEventListener('input',build);
document.addEventListener('change',build);
build();
</script>
</body>
</html>`;
}
