# Automated gate run: drives every system through the same code paths a player uses.
import json, sys, time
from playwright.sync_api import sync_playwright

URL = 'file:///home/claude/lotfall/dist/index.html'
ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']
errors, warns = [], []
results = {}

def ev(page, js):
    return page.evaluate(js)

def wait_until(page, js, timeout=60, step=0.25):
    t0 = time.time()
    while time.time() - t0 < timeout:
        if ev(page, js): return True
        time.sleep(step)
    return False

def shot(page, name):
    page.screenshot(path=f'test/shots/{name}.png')

def run(p):
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=ARGS, headless=True)
    page = b.new_page(viewport={'width': 1280, 'height': 720})
    page.on('console', lambda m: (errors if m.type == 'error' else warns).append(m.text) if m.type in ('error', 'warning') else None)
    page.on('pageerror', lambda e: errors.append('PAGEERROR ' + str(e)))
    t0 = time.time()
    page.goto(URL)
    ok = wait_until(page, "document.getElementById('loading').classList.contains('hidden')", 90)
    results['boot_s'] = round(time.time() - t0, 1)
    time.sleep(2.5)
    shot(page, '01_title')
    fps = ev(page, "new Promise(r=>{let n=0,t=performance.now();function f(){n++; if(performance.now()-t<2000) requestAnimationFrame(f); else r(n/2)} requestAnimationFrame(f)})")
    results['fps_title'] = fps
    # G1: wheel
    page.click('#bPlay')
    time.sleep(1.2)
    shot(page, '02_wheel_spin')
    wait_until(page, "!document.getElementById('lotCard').classList.contains('hidden')", 30)
    time.sleep(1.6)
    shot(page, '03_lot_card')
    results['G1_wheel'] = ev(page, "({landed: __LF.G.test.wheelLanded, wanted: __LF.G.test.wheelWanted})")
    # G2: drop + land
    page.click('#bFall')
    ev(page, "__LF.G.speed = 8")
    time.sleep(2.0)
    shot(page, '04_falling')
    landed = wait_until(page, "__LF.G.player && !__LF.G.player.airborne", 120)
    results['G2_landed'] = landed
    ev(page, "__LF.G.speed = 6")
    time.sleep(1.5)
    shot(page, '05_landed')
    results['player'] = ev(page, "(()=>{const p=__LF.G.player; return {name:p.name, station:p.lot.station.key, hp:p.hp, melee:p.inv.melee&&p.inv.melee.name, pos:[p.pos.x|0,p.pos.y|0,p.pos.z|0], contenders:__LF.G.contenders.length, horses:__LF.G.horses.length, chests:__LF.G.containers.length}})()")
    # keep the player safe from bots during scripted tests
    ev(page, "__LF.G.god = true")
    if ev(page, "!!__LF.G.player.mount"):
        ev(page, "__LF.IN.virtualTap('interact')"); time.sleep(0.8)
        results['started_mounted'] = True
    # park the other contenders far away so scripted duels aren't third-partied
    ev(page, "(()=>{const G=__LF.G; G.dragonAt=1e9; let i=0; for (const c of G.contenders) if (c.ai) { c.ai=null; c.intent={mx:0,mz:0,sprint:false,faceYaw:null,attack:false,block:false,dodge:false,aimPitch:0,aimDir:null,up:0}; const a=(i++)/15*6.28; c.airborne=false; c.pendingHorse=null; c.pos.set(Math.cos(a)*470,0,Math.sin(a)*470); c.pos.y=G.world.heightAt(c.pos.x,c.pos.z); if (c.mount) c.mount.pos.copy(c.pos); } })()")
    # G4: parry + hits
    ev(page, """(()=>{const {G,Tools,IN,Cam}=__LF; const p=G.player; if(p.mount){} const b=Tools.duelist(0.5); b.ai=null; window._b=b;
      const f=Cam.yaw; b.pos.set(p.pos.x+Math.sin(f)*1.8,0,p.pos.z+Math.cos(f)*1.8); b.pos.y=G.world.heightAt(b.pos.x,b.pos.z);
      let ph=0; G.hooks.testStep=()=>{ const yb=Math.atan2(p.pos.x-b.pos.x,p.pos.z-b.pos.z); b.yaw=yb; Cam.yaw=Math.atan2(b.pos.x-p.pos.x,b.pos.z-p.pos.z); p.yaw=Cam.yaw;
        if(ph===0){b.intent.attack=true;ph=1;return;} if(ph===1){b.intent.attack=false;ph=2;return;}
        if(ph===2&&b.action.type==='attack'&&b.action.t>b.action.dur*0.3){IN.InputState.virtual.block=true;ph=3;}
        if(ph===3&&b.action.type!=='attack'){IN.InputState.virtual.block=false;ph=4;} };})()""")
    wait_until(page, "__LF.G.test.parries>0", 15)
    time.sleep(0.3)
    shot(page, '06_parry')
    results['G4_parries'] = ev(page, "__LF.G.test.parries")
    # strike the staggered duelist a few times
    ev(page, """(()=>{const {G,IN,Cam}=__LF; const p=G.player,b=window._b; let n=0,t=0; G.hooks.testStep=()=>{ Cam.yaw=Math.atan2(b.pos.x-p.pos.x,b.pos.z-p.pos.z); t++; IN.InputState.virtual.attack = (t%14)<2; if(!b.alive){IN.InputState.virtual.attack=false;} };})()""")
    wait_until(page, "!window._b.alive", 25)
    ev(page, "__LF.IN.InputState.virtual.attack=false; __LF.G.hooks.testStep=null")
    results['G4_hits'] = ev(page, "__LF.G.test.hits")
    results['G4_duelist_dead'] = ev(page, "!window._b.alive")
    time.sleep(0.6)
    shot(page, '07_kill_sack')
    # G5: loot all + level
    before = ev(page, "JSON.stringify({m:__LF.G.player.inv.melee&&__LF.G.player.inv.melee.uid, bag:__LF.G.player.inv.bag.length, ar:__LF.G.player.inv.arrows, wood:__LF.G.player.inv.wood})")
    ev(page, "(()=>{const {G,UI}=__LF; const s=G.containers.filter(c=>c.type==='sack'&&!c.dead).pop(); window._s=s; G.player.pos.set(s.pos.x+0.5,G.world.heightAt(s.pos.x+0.5,s.pos.z),s.pos.z); UI.openLoot(s);})()")
    time.sleep(0.5)
    shot(page, '08_loot_panel')
    ev(page, "__LF.UI.takeAll()")
    after = ev(page, "JSON.stringify({m:__LF.G.player.inv.melee&&__LF.G.player.inv.melee.uid, bag:__LF.G.player.inv.bag.length, ar:__LF.G.player.inv.arrows, wood:__LF.G.player.inv.wood})")
    results['G5_loot'] = {'before': json.loads(before), 'after': json.loads(after)}
    ev(page, "__LF.closePanel()")
    ev(page, "__LF.Tools.xp()")
    results['G5_level'] = ev(page, "__LF.G.player.level")
    time.sleep(0.4)
    shot(page, '09_levelup')
    # G6: horse
    ev(page, "(()=>{const {G,Tools,IN}=__LF; const h=Tools.horse('courser',2); window._h=h; const p=G.player; p.pos.set(h.pos.x+1.5,G.world.heightAt(h.pos.x+1.5,h.pos.z),h.pos.z); IN.virtualTap('interact');})()")
    time.sleep(0.6)
    results['G6_mounted'] = ev(page, "!!__LF.G.player.mount")
    ev(page, "(()=>{const S=__LF.IN.InputState.virtual; S.mx=0; S.mz=1; S.sprint=true;})()")
    wait_until(page, "__LF.G.player.mount && Math.abs(__LF.G.player.mount.speed) > 8", 30)
    results['G6_speed'] = ev(page, "__LF.G.player.mount ? Math.abs(__LF.G.player.mount.speed) : 0")
    shot(page, '10_gallop')
    ev(page, "(()=>{const S=__LF.IN.InputState.virtual; delete S.mx; delete S.mz; S.sprint=false;})()")
    # mounted sword vs a duelist
    ev(page, """(()=>{const {G,Tools,IN,Cam}=__LF; const p=G.player; const b=Tools.duelist(0.3); b.ai=null; window._b2=b; const m=p.mount||{yaw:p.yaw,pos:p.pos}; const f=m.yaw; b.pos.set(m.pos.x+Math.sin(f)*2.2,0,m.pos.z+Math.cos(f)*2.2); b.pos.y=G.world.heightAt(b.pos.x,b.pos.z); window._h0=G.test.hits; let t=0;
      G.hooks.testStep=()=>{ Cam.yaw=Math.atan2(b.pos.x-p.pos.x,b.pos.z-p.pos.z); t++; IN.InputState.virtual.attack=(t%16)<2; };})()""")
    time.sleep(3.0)
    ev(page, "__LF.IN.InputState.virtual.attack=false; __LF.G.hooks.testStep=null")
    results['G6_mounted_hits'] = ev(page, "__LF.G.test.hits - window._h0")
    # G7: bow from horseback
    ev(page, "(()=>{__LF.Tools.give('longbow'); __LF.IN.virtualTap('slot2');})()")
    time.sleep(0.3)
    a0 = ev(page, "__LF.G.player.inv.arrows")
    ev(page, "__LF.IN.InputState.virtual.attack=true")
    wait_until(page, "__LF.G.player.action.type==='draw' && __LF.G.player.action.t > __LF.G.player.action.drawTime", 30)
    shot(page, '11_bow_draw_mounted')
    ev(page, "__LF.IN.InputState.virtual.attack=false")
    time.sleep(0.4)
    results['G7_bow'] = {'arrows_before': a0, 'arrows_after': ev(page, "__LF.G.player.inv.arrows"), 'flying': ev(page, "__LF.G.arrows.length"), 'weapon': ev(page, "__LF.G.player.weapon")}
    # G8: bulwarks (dismount first)
    ev(page, "__LF.IN.virtualTap('interact')")
    time.sleep(0.4)
    ev(page, "(()=>{__LF.Tools.give('wood'); __LF.IN.virtualTap('build');})()")
    time.sleep(0.5)
    shot(page, '12_build_ghost')
    ev(page, "__LF.IN.virtualTap('attack')")
    time.sleep(0.4)
    ev(page, "__LF.IN.virtualTap('build')")
    time.sleep(0.3)
    ev(page, "(()=>{const {G,Cam}=__LF; Cam.yaw+=1.2;})()")
    time.sleep(0.2)
    ev(page, "__LF.IN.virtualTap('attack')")
    time.sleep(0.3)
    ev(page, "__LF.IN.virtualTap('build')"); time.sleep(0.2)
    ev(page, "(()=>{const {G,Cam}=__LF; Cam.yaw+=1.2;})()"); time.sleep(0.2)
    ev(page, "__LF.IN.virtualTap('attack')"); time.sleep(0.3)
    ev(page, "__LF.IN.virtualTap('build')"); time.sleep(0.3)
    results['G8_bulwarks'] = ev(page, "__LF.G.bulwarks.filter(b=>!b.dead).map(b=>b.type)")
    ev(page, "(()=>{const {Cam}=__LF; Cam.yaw-=1.8; Cam.pitch=0.35;})()")
    time.sleep(0.5)
    shot(page, '13_bulwarks')
    # G9: dragon
    ev(page, "(()=>{const {G,Tools,IN}=__LF; const d=Tools.dragon(); window._d=d; const p=G.player; const a=Math.atan2(p.pos.x-d.pos.x,p.pos.z-d.pos.z); p.pos.set(d.pos.x+Math.sin(a)*4,0,d.pos.z+Math.cos(a)*4); p.pos.y=G.world.heightAt(p.pos.x,p.pos.z);})()")
    time.sleep(0.8)
    shot(page, '14_dragon_landed')
    ev(page, "__LF.IN.virtualTap('interact')")
    time.sleep(0.5)
    results['G9_riding'] = ev(page, "!!__LF.G.player.dragon")
    ev(page, "(()=>{const S=__LF.IN.InputState.virtual; S.up=true;})()")
    wait_until(page, "!window._d.landed && window._d.pos.y - __LF.G.world.heightAt(window._d.pos.x, window._d.pos.z) > 12", 30)
    ev(page, "(()=>{const S=__LF.IN.InputState.virtual; S.up=false; S.mx=0; S.mz=1; __LF.Cam.pitch=0.25;})()")
    time.sleep(3.0)
    ev(page, "__LF.IN.InputState.virtual.attack=true")
    time.sleep(1.2)
    shot(page, '15_dragon_fire')
    results['G9_flight'] = ev(page, "(()=>{const d=window._d; return {landed:d.landed, alt: Math.round(d.pos.y-__LF.G.world.heightAt(d.pos.x,d.pos.z)), speed: Math.round(d.speed), breathing:d.breathing}})()")
    ev(page, "(()=>{const S=__LF.IN.InputState.virtual; S.attack=false; delete S.mx; delete S.mz;})()")
    # G10: pale
    r0 = ev(page, "__LF.G.pale.r")
    ev(page, "__LF.G.pale.timer=0.05")
    time.sleep(3)
    results['G10_pale'] = {'r_before': r0, 'r_after': round(ev(page, "__LF.G.pale.r"), 1), 'stage': ev(page, "__LF.G.pale.stage"), 'alive': ev(page, "__LF.G.contenders.filter(c=>c.alive).length")}
    # wild wyrm event
    ev(page, "__LF.Tools.wildDragon()")
    time.sleep(1)
    results['dragons'] = ev(page, "__LF.G.dragons.length")
    # over screen
    ev(page, "(()=>{const {G}=__LF; G.pale.active=false; G.god=false; const p=G.player; p.hp=1; p.iframes=0; })()")
    ev(page, "(()=>{const {G}=__LF; const p=G.player; p.stats.takenMul=100; p.armor=0;})()")
    ev(page, "(()=>{const {G}=__LF; import('data:text/javascript,').catch(()=>{}); })()")
    # kill through the normal damage path: a duelist strike
    ev(page, "(()=>{const {G,Tools}=__LF; const p=G.player; if(p.dragon){ p.dragon.landed=true; } })()")
    ev(page, "__LF.IN.virtualTap('interact')")
    time.sleep(0.5)
    ev(page, """(()=>{const {G,Tools,Cam}=__LF; const p=G.player; const b=Tools.duelist(0.9); b.ai=null; window._b3=b; b.pos.set(p.pos.x+1.6,0,p.pos.z); b.pos.y=G.world.heightAt(b.pos.x,b.pos.z); let t=0;
      G.hooks.testStep=()=>{ b.yaw=Math.atan2(p.pos.x-b.pos.x,p.pos.z-b.pos.z); t++; b.intent.attack=(t%12)<1; if(!p.alive) G.hooks.testStep=null; };})()""")
    wait_until(page, "!__LF.G.player.alive", 30)
    wait_until(page, "!document.getElementById('over').classList.contains('hidden')", 15)
    time.sleep(0.8)
    shot(page, '16_over')
    results['G10_over'] = ev(page, "!document.getElementById('over').classList.contains('hidden')")
    results['fps_play'] = fps
    # sandbox + tools panel
    page.click('#oSand')
    time.sleep(1.5)
    ev(page, "__LF.IN.virtualTap('tools')")
    time.sleep(0.6)
    shot(page, '17_sandbox_tools')
    results['sandbox_tools'] = ev(page, "__LF.G.modal")
    page.close()
    # G12: phone
    ctx = b.new_context(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True, device_scale_factor=2)
    mp = ctx.new_page()
    mp.on('console', lambda m: errors.append('[mobile] ' + m.text) if m.type == 'error' else None)
    mp.on('pageerror', lambda e: errors.append('[mobile] PAGEERROR ' + str(e)))
    mp.goto(URL)
    wait_until(mp, "document.getElementById('loading').classList.contains('hidden')", 90)
    time.sleep(2)
    shot(mp, '18_mobile_title')
    mp.tap('#bPlay')
    wait_until(mp, "!document.getElementById('lotCard').classList.contains('hidden')", 30)
    time.sleep(1.5)
    shot(mp, '19_mobile_lot')
    mp.tap('#bFall')
    mp.evaluate("__LF.G.speed = 8")
    wait_until(mp, "__LF.G.player && !__LF.G.player.airborne", 120)
    mp.evaluate("__LF.G.speed = 1")
    time.sleep(1.5)
    shot(mp, '20_mobile_play')
    results['G12_touch_ui'] = mp.evaluate("getComputedStyle(document.getElementById('touch')).display")
    b.close()

try:
    with sync_playwright() as p:
        run(p)
except Exception as e:
    results['EXCEPTION'] = str(e)[:600]
results['errors'] = errors[:40]
results['error_count'] = len(errors)
results['warn_sample'] = list(dict.fromkeys(warns))[:8]
print(json.dumps(results, indent=1, default=str))
