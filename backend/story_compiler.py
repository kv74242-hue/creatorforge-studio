import json
import os
import re
import shutil
import subprocess
from typing import Any

import httpx

BACKGROUND_KEYWORDS = [
    (re.compile(r"\b(mirror|reflection|vanity|bathroom)\b", re.I), "mirror_room"),
    (re.compile(r"\b(retina|eyeballs?|photons?|focus light|optic nerve|cornea|transparent.*eye|pass(?:es)? straight through)\b", re.I), "eye_optics"),
    (re.compile(r"\b(bakery|pastry|pastries|float\w*\s+donut|donuts?\s+float)\b", re.I), "bakery_shop"),
    (re.compile(r"\b(domino\w*|knock(?:ed|s)? over|chain collapse)\b", re.I), "usa_soviet"),
    (re.compile(r"\b(nuclear|atomic|fission|uranium|plutonium|manhattan project|radioactive)\b", re.I), "usa_nuke"),
    (re.compile(r"\b(us dollar|global.*dollar|dollar scale|currency|currencies|inflation|balance scale|trade scale|reserve currency|exchange rate)\b", re.I), "usa_dollar"),
    (re.compile(r"\b(hollywood|film reel|vinyl|pop culture|box office|blockbusters?)\b", re.I), "usa_culture"),
    (re.compile(r"\b(gps|smartphone\w* dead|no signal|satellites? drop|internet.*down)\b", re.I), "usa_tech"),
    (re.compile(r"\b(apollo|moon landing|space race|red rocket|nasa)\b", re.I), "usa_space"),
    (re.compile(r"\b(pitch black|blind(?:ed|ness|ly)?|grope|lamppost|street pole|bumped? into|slam\w*.*pole)\b", re.I), "blind_street"),
    (re.compile(r"\b(raindrops?|rain\w*\s+silhouette|thermal|heat signature|muddy footprints?)\b", re.I), "rain_thermal"),
    (re.compile(r"\b(sound waves?|anti[- ]?noise|noise[- ]?cancel\w*|phase[- ]?cancel\w*|oscilloscop\w*|interferenc\w*|wi-?fi|radio waves?|bluetooth|frequency|decibel\w*|pressure waves?|acoustic|electromagnetic)\b", re.I), "wave_physics"),
    (re.compile(r"\b(monarch\w*|crown\w*|throne|guillotine|royal power)\b", re.I), "usa_monarchy"),
    (re.compile(r"\b(world war|artillery|ww2|wwii|no factories)\b", re.I), "usa_ww2"),
    (re.compile(r"\b(taj mahal|red fort|humayun|heritage|monuments?|palaces?|temples?|chola|architecture|courtyard|fortress\w*|carved stone)\b", re.I), "heritage_monument"),
    (re.compile(r"\b(mughals?|panipat|1526|babur|akbar|aurangzeb|rajputs?|vijayanagara|maratha\w*|sultanate|subcontinent|east india|kingdoms?|dynast\w*|empires?|invad\w*|invasion|conquer\w*|colonial\w*|gdp|textiles?)\b", re.I), "history_map"),
    (re.compile(r"\b(lounge|living rooms?|sofa|couch|warm rooms?|clothes stay solid|headless)\b", re.I), "modern_lounge"),
    (re.compile(r"\b(corridor|hallway|c-4|cellblock)\b", re.I), "jail_corridor"),
    (re.compile(r"\b(jail|prison|cell|bunk|bars|inmate|lockup|cellmate)\b", re.I), "jail"),
    (re.compile(r"\b(siren|police car|cruiser|arrest|handcuff|driveway)\b", re.I), "police"),
    (re.compile(r"\b(servers?|racks?|reboot|mainframe)\b", re.I), "server_room"),
    (re.compile(r"\b(freeze|froze button|click later|terminal)\b", re.I), "monitor_click"),
    (re.compile(r"\b(keypad|insert.*card|shoved.*card|pin|atm\s+glitch|midnight\s+atm)\b", re.I), "atm_insert"),
    (re.compile(r"\b(tv|television|broadcast|news|studio|confess|interview|anchor)\b", re.I), "tv"),
    (re.compile(r"\b(apartments?|house|living rooms?|sofa|couch|stash|home|rooms?)\b", re.I), "house"),
    (re.compile(r"\b(mountains?|himalayas?|tibet|peaks?|cliffs?|everest|terrain|altitude)\b", re.I), "mountain"),
    (re.compile(r"\b(planetary|space|orbit|planets?|earth|moon|mars|rockets?|universe|stars?|astronauts?|satellites?)\b", re.I), "space"),
    (re.compile(r"\b(labs?|laboratory|science|experiments?|microscopes?|kevlar|armor|bullets?|physics|molecules?)\b", re.I), "lab"),
    (re.compile(r"\b(oceans?|sea|water|ships?|tidal waves?|ocean waves?|submarines?|sharks?|sailboats?)\b", re.I), "ocean"),
    (re.compile(r"\b(airports?|terminals?|boarding|gates?|flights?|airlines?|passports?|luggage)\b", re.I), "airport"),
    (re.compile(r"\b(cabins?|jets?|airplanes?|in-flight|pilot|oxygen mask)\b", re.I), "airplane"),
    (re.compile(r"\b(eyeballs?|rod cells|cone cells|pupil|biology)\b", re.I), "eye_lab"),
    (re.compile(r"\b(diner|waiters?|burgers?|fries|shakes)\b", re.I), "diner_gray"),
    (re.compile(r"\b(offices?|boss|desks?|audit|company|banks?|meetings?|executives?|invoices?|guards?|fraud)\b", re.I), "office"),
    (re.compile(r"\b(bedroom|light switch|sunrise|night vision|3 a\.m|rod vision|monochrome|door|reflection)\b", re.I), "dark_bedroom"),
    (re.compile(r"\b(fluorescent|day shift|blackout shades)\b", re.I), "bright_office"),
    (re.compile(r"\b(backyard|bushes|raccoon|high beams?|headlights?|alleyway|streetlight|raindrop|puddle)\b", re.I), "dark_alley"),
    (re.compile(r"\b(night|midnight|dark|alley|secret|crime|atm|bartender|card)\b", re.I), "city_night"),
    (re.compile(r"\b(streets?|city|road|cars?|traffic|stores?|outside|walk|crosswalk)\b", re.I), "street"),
    (re.compile(r"\b(india|indian|bharat|south asia|delhi|mumbai|kolkata|chennai|bengaluru|countries|country|nations?|continent)\b", re.I), "history_map"),
    (re.compile(r"\b(stage|crowd|audience|spotlight|speech|present)\b", re.I), "stage"),
]

PROP_KEYWORDS = [
    (re.compile(r"\b(duffel|bag|luggage|suitcase|baggage)\b", re.I), "duffel"),
    (re.compile(r"\b(atm|credit card|debit card|card)\b", re.I), "card"),
    (re.compile(r"\b(donut|doughnut|snack|lunch|pretzel|sandwich)\b", re.I), "donut"),
    (re.compile(r"\b(coffee|espresso|mug)\b", re.I), "coffee"),
    (re.compile(r"\b(noodle|ramen|soup|cup)\b", re.I), "ramen"),
    (re.compile(r"\b(mic|microphone|confess|brag|interview)\b", re.I), "mic"),
    (re.compile(r"\b(clipboard|escort|cellblock|headcount)\b", re.I), "clipboard"),
    (re.compile(r"\b(shovel|dig|tunnel|hole)\b", re.I), "shovel"),
    (re.compile(r"\b(bullet|shoot|gun|shot|pistol|velocity|speed)\b", re.I), "bullet"),
    (re.compile(r"\b(armor|vest|kevlar|bulletproof|plate|chainmail)\b", re.I), "armor_vest"),
    (re.compile(r"\b(shield|protect|block|defend)\b", re.I), "shield"),
    (re.compile(r"\b(money|cash|dollars?|\$\d|profit|cost|bill|rich|wealth|salary|wage|stolen|steal)\b", re.I), "cash_stack"),
    (re.compile(r"\b(ticket|pass|golden|vip|key)\b", re.I), "golden_ticket"),
    (re.compile(r"\b(folder|audit|file|report|document|paper|contract)\b", re.I), "audit_folder"),
    (re.compile(r"\b(champagne|toast|celebrate|pop|drink)\b", re.I), "champagne"),
    (re.compile(r"\b(rocket|launch|boost|thruster)\b", re.I), "rocket"),
    (re.compile(r"\b(black hole|event horizon|singularity)\b", re.I), "black_hole"),
    (re.compile(r"\b(planet|earth|mars|saturn|jupiter|moon|orbit|solar|gravity|star|cosmos|universe)\b", re.I), "planet"),
    (re.compile(r"\b(plane|jet|flight|airline|wing|aircraft)\b", re.I), "airplane"),
    (re.compile(r"\b(submarine|sub|hull|ballast|periscope|dive|underwater)\b", re.I), "submarine"),
    (re.compile(r"\b(mountain|himalaya|peak|terrain)\b", re.I), "mountain"),
    (re.compile(r"\b(car|vehicle|drive|crash|truck)\b", re.I), "car"),
    (re.compile(r"\b(heart|pulse|blood|chest|alive)\b", re.I), "heart"),
    (re.compile(r"\b(brain|neuro\w*|think|smart|genius|idea|memory)\b", re.I), "brain"),
    (re.compile(r"\b(chart|ticker|graph|10,000|percent|data|stats|climb)\b", re.I), "chart"),
    (re.compile(r"\b(laptop|computer|code|ai|app|software|screen)\b", re.I), "laptop"),
    (re.compile(r"\b(phone|mobile|text|call|social|scroll)\b", re.I), "phone"),
    (re.compile(r"\b(flashlight|torch|beam)\b", re.I), "flashlight"),
    (re.compile(r"\b(trophy|winner|win|won|medal|best)\b", re.I), "trophy"),
    (re.compile(r"\b(force|impact|shockwave|ripple|pressure|energy|wave)\b", re.I), "red_ripple"),
    (re.compile(r"\b(spark|explosion|boom|fire|heat|blast)\b", re.I), "sparks"),
]

VALID_BACKGROUNDS = {"atm_insert", "server_room", "monitor_click", "police", "jail_corridor", "airport", "airplane", "office", "house", "tv", "jail", "lab", "studio_blue", "space", "street", "city_night", "ocean", "stage", "mountain", "dark_bedroom", "dark_alley", "eye_lab", "bright_office", "kitchen_hall", "lego_floor", "eye_macro", "skyline_office", "diner_gray", "backyard_night", "car_dash_pov", "mailbox_crash", "mirror_room", "eye_optics", "bakery_shop", "blind_street", "rain_thermal", "modern_lounge", "wave_physics", "history_map", "heritage_monument", "usa_shatter", "usa_colonies", "usa_monarchy", "usa_ww2", "usa_nuke", "usa_soviet", "usa_space", "usa_tech", "usa_culture", "usa_dollar", "usa_globe", "usa_domino1776", "india_map_vanish", "india_zero_math", "india_taj_vanish", "india_spice_ships", "india_isro_moon", "india_tech_health", "india_himalaya", "india_globe_impact"}
VALID_CAMERAS = {"wide", "medium", "closeup", "close_up", "atm_close", "low_angle", "over_shoulder", "orbit", "crane", "dolly_shock", "push", "pull", "zoom_in", "zoom_out", "pan_right", "pan_left", "shake", "slow_mo", "floor_pov", "dash_pov"}
VALID_ACTIONS = {"talk", "walk", "run", "point", "slap", "sit", "cheer", "panic", "swipe"}
VALID_EMOTIONS = {"neutral", "happy", "smirk", "laughing", "angry", "shocked", "sad", "serious", "squint"}
VALID_POSES = {
    "", "seated", "bunk_slump", "angry_fists", "eat_noodles", "laugh_point_down",
    "toast_tip", "laugh_wave", "brag_talk", "point_tv", "sleep", "card_insert",
    "toss_cash", "magic_pull", "atm_tap", "point_up", "stuff_bag", "arms_up",
    "atm_reach", "donut_bite", "arrest_point", "notepad_shock", "ask_question",
    "flick_switch", "step_over", "hold_phone", "hold_prop", "cover_eyes", "shine_light",
    "hold_bag", "crash_mailbox", "snap_vanish", "sneak_tiptoe", "grope_blind", "stumble_bump",
}
VALID_GRADES = {"night_vision", "blinding", "live_gray", "headbeam_flash", ""}

SFX_MAP = {
    "impact": "impactpunch-heavy-000.ogg",
    "slam": "impactwood-heavy-000.ogg",
    "metal": "impactmetal-heavy-000.ogg",
    "bell": "impactbell-heavy-000.ogg",
    "glass": "impactglass-heavy-000.ogg",
    "footsteps": "footstep-concrete-000.ogg",
    "door": "dooropen-1.ogg",
    "paper": "bookplace1.ogg",
    "click": "metalclick.ogg",
    "cloth": "cloth1.ogg",
    "whoosh": "cloth1.ogg",
    "pop": "dropleather.ogg",
    "alert": "impactbell-heavy-000.ogg",
}


def _detect_bg(text: str, style: str, prev_bg: str) -> str:
    if style == "zach_3d":
        for pat, bg in BACKGROUND_KEYWORDS:
            if pat.search(text):
                return bg
        return "studio_blue"
    for pat, bg in BACKGROUND_KEYWORDS:
        if pat.search(text):
            return bg
    return prev_bg or "office"


def _detect_props(text: str) -> list[str]:
    found = []
    for pat, prop in PROP_KEYWORDS:
        if pat.search(text) and prop not in found:
            found.append(prop)
        if len(found) >= 3:
            break
    return found


def _detect_action_and_emotion(text: str) -> tuple[str, str, str, str]:
    t = text.lower()
    if re.search(r"\b(laugh\w*|lol|chuckl\w*|mock\w*|jeer\w*|haha|sucker)\b", t):
        return "point", "laughing", "zoom_in", "bell"
    if re.search(r"\b(slam\w*|slap\w*|hit|strike|struck|smash\w*|impact\w*|bullet|crash\w*|boom)\b", t):
        emo = "shocked" if re.search(r"\b(bullet|crash|boom|slam|impact)\b", t) else "smirk"
        return "slap", emo, "shake", "slam" if "folder" in t or "desk" in t else "impact"
    if re.search(r"\b(shock\w*|panic\w*|gasp\w*|horrified|stunned|oh no|21 million|disaster|pressure|drop)\b", t):
        return "panic", "shocked", "zoom_in", "glass"
    if re.search(r"\b(rac\w+|run\w*|ran|sprint\w*|chas\w*|rush\w*|hurr\w*)\b", t):
        return "run", "angry", "pan_right", "footsteps"
    if re.search(r"\b(walk\w*|stroll\w*|enter\w*|step\w*|arriv\w*|approach\w*)\b", t):
        return "walk", "happy" if "smil" in t or "stroll" in t else "neutral", "pan_right", "footsteps"
    if re.search(r"\b(celebrat\w*|pop\w*|champagne|won|win|smil\w*|happy|cheer\w*)\b", t):
        return "cheer", "happy", "zoom_in", "bell"
    if re.search(r"\b(sit|sat|desk|office|eat\w*|lunch|sandwich|pretzel)\b", t):
        return "sit", "smirk" if "smirk" in t else "neutral", "medium", "paper"
    if re.search(r"\b(angry|greedy|yell\w*|furious|snatch\w*|steal|stole)\b", t):
        return "point", "angry", "medium", "cloth"
    if re.search(r"\b(siren\w*|alarm\w*|alert\w*|warning\w*|emergency|chaos)\b", t):
        return "panic", "shocked", "orbit", "alert"
    if re.search(r"\b(float\w*|lift\w*|weightless|zero gravity|tumble|launch\w*|rocket|whoosh)\b", t):
        return "point", "shocked", "pan_right", "whoosh"
    if re.search(r"\b(flash\w*|sensor\w*|blink\w*|spark\w*|zero point)\b", t):
        return "point", "serious", "push", "pop"
    if re.search(r"\b(why|how|secret|you see|imagin\w*|actually|because|explain\w*)\b", t):
        return "talk", "smirk", "medium", "click"
    return "talk", "neutral", "wide", "whoosh" if re.search(r"\b(planet\w*|globe|orbit|world|entire)\b", t) else "click"


def _clean_subject(topic: str) -> str:
    s = re.sub(
        r"^(what if|imagine if|suppose|how do|how does|how did|how can|how would|why do|why does|why is|why are|why can|what happens when|what makes|what causes)\s+",
        "",
        topic.strip(),
        flags=re.I,
    ).strip()
    s = re.sub(r"\b(work|works|happen|happens)$", "", s, flags=re.I).strip()
    return s or topic


def _offline_fallback_lines(prompt: str, style: str, target_seconds: int) -> list[str]:
    norm_prompt = re.sub(r"\binvavded\b", "invaded", prompt.strip(), flags=re.I)
    topic = re.sub(r"^(explain|make a video about|create an animation about|tell a story about|short video about)\s+", "", norm_prompt, flags=re.I).strip().rstrip(".?!")
    if not topic:
        topic = "an unexpected everyday mystery"
    cond = re.sub(r"^(what if|imagine if|suppose)\s+", "", topic, flags=re.I).strip() or topic
    had_cond = cond.lower() != topic.lower()
    low = topic.lower()
    is_q = bool(re.match(r"^(how|why|what happens when|what makes|what causes)\b", low))
    subj = _clean_subject(topic)
    n_beats = max(5, min(16, round(target_seconds / 4.1)))
    if re.search(r"\b(kevlar|bullet\w*|armor|shield|vest)\b", low):
        hook = f"{topic}?" if is_q else f"Have you ever wondered about {cond}?"
        zoom_subj = subj if is_q else cond
        lines = [
            hook,
            "At first glance, the simple explanation seems completely obvious.",
            f"But when you zoom closer into {zoom_subj}, the physics flips completely.",
            "Hidden forces build up rapidly right at the point of impact inside a science lab.",
            "Slowing time down reveals how energy redirects cleanly instead of breaking through.",
            "And that hidden chain reaction is the real scientific reason behind it.",
        ]
    elif re.search(r"\b(sound|noise|cancel\w*|headphone\w*|earbud\w*|speaker\w*|acoustic\w*|decibel\w*|echo\w*|sonic|wi-?fi|radio waves?|bluetooth|frequency|wave)\b", low):
        if re.search(r"\b(wi-?fi|wifi|router|radio|bluetooth|signal)\b", low):
            lines = [
                f"{topic}?" if is_q else f"Imagine watching {cond} travel through your entire apartment right now.",
                "Around your couch invisible electromagnetic radio waves bounce off every corner and wall.",
                "Red carrier pressure waves push forward while counter-phase signals filter out interference.",
                "Dense metal pipes reflect peaks backward until opposing waves collide mid-air.",
                "Inside a wireless lab, oscilloscope monitors isolate clean high-speed frequency packets.",
                "On television, engineers replay how concrete bends amplitude without dropping your connection.",
                "Turns out ordinary walls barely slow down light-speed signal waves inside your living room.",
            ]
        else:
            lines = [
                f"{topic}?" if is_q else f"Imagine stepping onto a loud city street where {cond} happens live.",
                "Inside your living room, padded earcups alone only muffle high-pitched chatter.",
                "Tiny built-in microphones sample incoming red pressure waves thousands of times a second.",
                "An internal chip instantly generates an exact upside-down blue anti-noise wave.",
                "When opposing red and blue sound waves cancel mid-air, the waveform flattens cleanly to zero.",
                "Inside a science lab, waveform monitors drop street chaos straight to silent baseline.",
                "Your headphones never erase noise — pure physics simply subtracts one wave from another.",
            ]
    elif re.search(r"\b(onion\w*|tear\w*|acid|chemical|reaction|heat|fire|burn|microwav\w*|electric\w*|battery|lightning|volt|spark|magnet\w*|laser)\b", low):
        if re.search(r"\b(onion|cry|tear)\b", low):
            lines = [
                f"{topic}?" if is_q else f"Wait — imagine if {cond} every time you stepped into a bakery.",
                "An uncut onion sits harmlessly on the counter until a blade slices right through its cells.",
                "Inside the science lab, broken enzymes spark a fast chemical chain reaction upward.",
                "Volatile gas rises straight toward your cornea and mixes into natural tears on impact.",
                "That microscopic drop flashes mild acid warnings straight along your optic nerve.",
                "Back in your living room, emergency tears rush out simply to flush the irritants clean.",
            ]
        else:
            lines = [
                f"{topic}?" if is_q else f"Wait — imagine the split second {cond} triggers right inside your home.",
                "At first everything across your sofa and sunny kitchen counter looks completely calm.",
                "Suddenly invisible energy pressure waves start racing rapidly back and forth.",
                "Inside a physics lab, sensors capture heat and voltage spiking across every circuit.",
                "News anchors replay the thermal breakdown on television while slow-motion traces glow.",
                "One microscopic chain reaction quietly powers the everyday tech you never think twice about.",
            ]
    elif re.search(r"\b(airplane|flight|jet|aviation|pilot|wings?|parachute|altitude|cabin|thirty thousand)\b", low):
        if is_q:
            lines = [
                f"{topic}?",
                "From your cabin window, heavy aluminum wings look way too solid to stay suspended mid-air.",
                "Over snowy mountain air currents, curved wingtips force airflow downward faster than underneath.",
                "Inside an aerodynamics lab, pressure gauges show low pressure pulling smoothly above every wing.",
                "At airport control towers, radar tracks lift balancing gravity across millions of flights safely.",
                "Turns out invisible rushing air creates invisible lifting power stronger than steel.",
            ]
        else:
            lines = [
                f"Wait — imagine what happens at thirty thousand feet the split second {cond}.",
                "At the busy airport terminal boarding looks completely routine right before takeoff.",
                "Mid-flight inside the private cabin, alarms chime as yellow oxygen masks snap downward.",
                "Pilots dive smoothly past snowy mountain peaks toward thick breathable lower air.",
                "Inside the engineering lab, sealed hull sensors track cabin pressure stabilizing fast.",
                "Live television cameras capture a smooth emergency landing safely back on the runway.",
            ]
    elif re.search(r"\b(?:black\s*holes?|event horizon|singularity|spacetime|mars|red planet)\b", low):
        if "mars" in low or "red planet" in low:
            lines = [
                f"{topic}?" if is_q else f"Wait — imagine stepping out onto Mars the second {cond}.",
                "From your living room television, dusty red horizons across the Mars skyline look serene.",
                "Floating above the red planet in outer space, satellites beam frozen atmospheric telemetry home.",
                "Inside a planetary science lab, sensors reveal choking thin dust and sub-zero pressure spikes.",
                "Engineers track every rover survival test across crimson valleys on live television.",
                "Turns out living beneath a thick Earth atmosphere is the greatest superpower we already own.",
            ]
        else:
            lines = [
                f"{topic}?" if is_q else f"A black hole bends space so hard that even time slows down.",
                "Its event horizon forms an invisible boundary where escape speed exceeds 300,000 km/s.",
                "Near that glowing accretion disk, swirling plasma heats past millions of degrees before vanishing.",
                "Gravitational time dilation stretches one hour near the rim into years for distant observers.",
                "Once light crosses inside, warped spacetime curves every possible path straight to the core.",
                "Black holes are not cosmic vacuum cleaners — they are pure gravity rewriting geometry itself.",
            ]
    elif re.search(r"\b(?:super)?volcan\w*\b|\b(?:lava|magma|eruption|caldera|pyroclastic)\b", low):
        lines = [
            f"{topic}?" if is_q else "A supervolcano hides a continent-sized magma furnace miles underground.",
            "Over thousands of years, molten magma pools beneath a volcanic mountain crust until chamber pressure hits critical limits.",
            "Seismographs spike sharply as earthquakes fracture overlying bedrock days before the blast.",
            "When it erupts, towering ash plumes rocket past 30 km straight into the stratosphere.",
            "Reflective sulfate aerosols spread globally, blocking sunlight and dropping Earth's temperature by several degrees.",
            "Earth's calmest landscapes often sit right on top of a sleeping planetary engine.",
        ]
    elif re.search(r"\b(internet|submarine cable\w*|undersea cable\w*|fiber optic\w*)\b", low):
        lines = [
            f"{topic}?" if is_q else "Nearly 99% of global internet traffic travels under the ocean — not by satellite.",
            "Over 550 submarine fiber-optic cables stretch across abyssal plains linking every continent.",
            "Inside armored sheaths, glass strands thinner than a human hair bounce laser pulses at 200,000 km/s.",
            "Optical repeaters spaced every 60 km boost fading light signals across thousands of ocean miles.",
            "That speed lets a packet cross the Atlantic and return in under 70 milliseconds.",
            "Our modern cloud actually rests on delicate glass threads lying miles beneath the waves.",
        ]
    elif re.search(r"\b(top \d+|facts?|surprising|listicle)\b", low) and re.search(r"\b(space|planet\w*|solar|galaxy|universe|star\w*|cosmos|astronomy)\b", low):
        lines = [
            f"Five mind-blowing facts about space you probably never knew.",
            "Fact 1: Venus spins backward and hits 450°C — hotter than Mercury despite being farther from the Sun.",
            "Fact 2: One million Earths could fit inside the Sun, making up 99.8% of our solar system's mass.",
            "Fact 3: Sunlight travels 150 million km and takes 8 MIN just to reach your eyes.",
            "Fact 4: Jupiter is so massive that 1,300× more Earths could sit inside its swirling clouds.",
            "Fact 5: Footprints left on the Moon stay untouched for millions of years with zero wind or rain.",
        ]
    elif re.search(r"\b(gravity|weightless|zero[- ]?g|floating|float\w*\s+up)\b", low) or (style != "kinetic" and re.search(r"\b(space|planet|rocket|orbit|earth|moon|universe|star)\b", low)):
        if is_q:
            lines = [
                f"{topic}?",
                "At first your living room floor feels completely flat and solid under your shoes.",
                "Zooming above the skyline office reveals curved invisible fields wrapping the entire planet.",
                "Out in outer space, satellites orbit endlessly by falling forward just fast enough to miss Earth.",
                "Inside a physics lab, sensors measure orbital speed balancing relentless downward pull.",
                "Turns out one invisible cosmic curve holds planets, moons, and oceans cleanly in place.",
            ]
        else:
            lines = [
                f"Wait — imagine if {cond} actually happened right this second.",
                "At first your living room and sunny neighborhood street feel completely ordinary.",
                "Suddenly gravity flips to zero and coffee mugs float upward in slow motion.",
                "Even inside high-rise offices everything weightless lifts right off the desks.",
                "In orbit satellites tumble out of position across outer space while sirens flare.",
                "In the science lab sensors flash zero point zero meters per second squared.",
                "Outside, cars lift off the street as crowds wave helplessly in weightless chaos.",
                "Turns out one invisible planetary curve holds our entire world together.",
            ]
    elif re.search(r"\b(invisible|invisibility|vanish|disappear|transparent)\b", low):
        lines = [
            f"Imagine waking up tomorrow able to turn completely invisible at will.",
            "You snap your fingers in the bathroom mirror and watch your reflection vanish into thin air.",
            "Sneaking past customers at a bakery while a glazed donut floats mid-air feels unstoppable.",
            "Wait — behind this superpower hides a brutal physics catch nobody warns you about.",
            "Normal human eyes only see because solid lenses focus photons straight onto your retina.",
            "Turn your retinas completely transparent and photons pass straight through without hitting anything.",
            "So the split second you vanish, you grope completely pitch black blind and slam into poles.",
            "Worse, your clothes stay solid so your empty headless hoodie floats down the living room.",
            "Outside, falling raindrops splash around your silhouette beside muddy footprints and thermal cameras.",
            "Suddenly staying visible inside a warm living room with real sight sounds ten times better.",
        ]
    elif re.search(r"\b(see in the dark|night vision|pitch dark|darkness|nighttime)\b", low):
        lines = [
            f"What if tomorrow morning {cond}?",
            "Simple midnight routines like walking down the hall suddenly feel superhuman.",
            "Wait — behind every biological superpower hides a brutal trade-off.",
            "At seven a.m. normal bedroom sunlight hits your eyes like a flashbang.",
            "Even grabbing coffee at a bright office forces blackout shades indoors.",
            "So sometimes ordinary human biology beats sci-fi upgrades every single day.",
        ]
    elif re.search(r"\b(top \d+|facts?|surprising|listicle)\b", low) and re.search(r"\b(brain|mind|memory|neuro\w*|body|human)\b", low):
        lines = [
            "Five surprising facts about the human brain most people never learn.",
            "Fact 1: Your brain uses 20% of your body's total energy despite weighing under 3 pounds.",
            "Fact 2: About 86 billion neurons fire signals past 260 mph across microscopic synapses.",
            "Fact 3: Your mind cannot truly multitask — it rapidly switches focus every 0.3 seconds.",
            "Fact 4: Short-term memory holds roughly 4 items at once before older thoughts overwrite them.",
            "Fact 5: Deep sleep physically flushes toxic metabolic waste clean from neural pathways nightly.",
        ]
    elif re.search(r"\b(body|eye|brain|sleep|human|heart|biology|vision|dream|food|drink|sugar|yawn)\b", low):
        if is_q:
            lines = [
                f"{topic}?",
                "Inside your quiet bedroom at night, millions of neurons keep firing non-stop electrical signals.",
                "Behind closed eyes photons pause while deep memory optics replay vivid chaotic images.",
                "Inside the biology science lab, sensors reveal heart rate and brainwaves spiking like broad daylight.",
                "Experts explain on television how this nightly reset sharpens human focus for morning.",
                "Turns out your sleeping brain stays nearly as busy indoors as it is out on the street.",
            ]
        else:
            lines = [
                f"Imagine if starting today {cond} for an entire month straight.",
                "During morning rush you walk out onto the street feeling ten times sharper.",
                "At the bakery counter your brain fires faster than anyone around you.",
                "Wait — inside the science lab monitors reveal a brutal biological backlash.",
                "Your heart and eyes overheat as photoreceptors struggle to recalibrate in daylight.",
                "Friends on television watch news crews unpack the wild side effects live.",
                "Turns out balanced human biology beats extreme shortcuts every single day.",
            ]
    elif re.search(r"\b(sky blue|rainbow|prism|refract|wavelength|color of|sunlight|sunrise)\b", low):
        if is_q:
            lines = [
                f"{topic}?",
                "Standing outdoors on a clear city street, white sunlight looks completely colorless.",
                "Passing white sunlight through an optics prism splits every rainbow wavelength sideways.",
                "Inside a physics science lab, blue short wavelengths scatter wildly across air molecules.",
                "Your retina catches scattered cerulean photons pouring across the entire upper dome.",
                "Turns out everyday blue sky is nature scattering short wavelengths across open air.",
            ]
        else:
            lines = [
                f"Wait — imagine what happens to daylight when {cond}.",
                "Step outside onto your street as sunlit rays bend into surreal violet and orange ribbons.",
                "Inside an optics lab, prism sensors chart scattering angles flipping across the spectrum.",
                "News anchors report on live television while red horizons glow around every building.",
                "Turns out thin atmospheric dust controls every color painted above your head.",
            ]
    elif re.search(r"\b(ai|artificial intelligence|machine learning|neural|algorithm|robot\w*|internet|computer|coding|software)\b", low):
        if is_q:
            lines = [
                f"{topic}?",
                "From your desk inside a skyline office, typing one prompt launches billions of calculations.",
                "Inside glowing data center servers, digital networks route massive pattern weights rapidly.",
                "Zooming inside our AI science lab reveals neural matrices tuning weights step by step.",
                "Within seconds clean structured predictions flash across modern lounge screens worldwide.",
                "Turns out layered linear math transforms pure statistics into lifelike problem solving.",
            ]
        else:
            lines = [
                f"Nobody was ready for the split second {cond}.",
                "At first glowing server racks across darkened facilities hummed silently at midnight.",
                "Inside every skyline office screens froze as neural algorithms rewrote global workflows.",
                "Scientists inside the AI lab watched pattern metrics climb exponentially off every chart.",
                "On television anchors unpacked how automated neural code changed daily life forever.",
                "One algorithmic shift quietly reshaped almost every connected screen on Earth.",
            ]
    elif re.search(r"\b(volcano\w*|lava|magma|eruption|earthquake|tornado|hurricane|tsunami|glacier)\b", low):
        if is_q:
            lines = [
                f"{topic}?" ,
                "Deep underneath serene green mountains and busy streets, tectonic plates slowly grind forward.",
                "Pressure builds inside trapped chambers like a shaken bottle locked beneath miles of rock.",
                "Inside a geological science lab, seismographs spike violently seconds before the surface cracks.",
                "Out across coastal ocean waters or peaks, colossal waves of energy shoot upward fast.",
                "Turns out Earth's quiet surface floats above a restless molten engine underneath.",
            ]
        else:
            lines = [
                f"Wait — imagine what happens the exact split second {cond}.",
                "High above serene snow-capped mountain ridges, dense ash clouds rocket miles into the sky.",
                "Outside city streets rattle as heavy glass windows shake and sirens flood every intersection.",
                "Inside an earth science lab, pressure monitors climb straight past critical red thresholds.",
                "Live news anchors track giant thermal rings circling Earth on television from orbit.",
                "One hidden tectonic shift underneath can reshape an entire continent in minutes.",
            ]
    elif re.search(r"\b(ocean|sea|water|submarine|shark|ice|freeze|melt)\b", low):
        if is_q:
            lines = [
                f"{topic}?",
                "Along the ocean coast waves swell cleanly while ships rock steadily across deep blue swells.",
                "Zooming inside the marine science lab reveals water molecules locking into wider crystal rings.",
                "At freezing temperatures, floating ice sheets lock cleanly at the surface instead of sinking.",
                "Even from outer space astronauts track bright reflective ocean currents spinning around Earth.",
                "It proves how one tiny atomic bond keeps Earth's ocean ecosystem thriving every day.",
            ]
        else:
            lines = [
                f"What would actually happen the second {cond}?",
                "Along the ocean coast waves freeze mid-swell while boats tilt sideways.",
                "Scientists inside the marine lab watch pressure gauges spike to extreme levels.",
                "Meanwhile city streets brace as coastal sirens echo across every skyline office.",
                "Even from outer space astronauts watch giant weather rings swirl across Earth.",
                "It proves how delicate Earth's ocean engine really is underneath the surface.",
            ]
    elif re.search(r"\b(bartender|atm\s+glitch|midnight\s+atm|1\.6\s*million)\b", low):
        lines = [
            "A broke bartender discovered a midnight ATM glitch worth 1.6 million dollars.",
            "At 1:00 AM, pulling his card out during a bank sync wiped his daily withdrawal limit.",
            "The server went offline for maintenance while cash kept pouring straight into his duffel bag.",
            "For months he lived like a millionaire while automated bank logs quietly flagged every withdrawal.",
            "Then bragging about the loophole live on television sent investigators straight to his door.",
            "One midnight software bug turned an empty balance into 1.6 million — and a federal arrest.",
        ]
    elif re.search(r"\b(money|bank|atm|rich|million|crypto|tax|scam|business|office)\b", low):
        if is_q:
            lines = [
                f"{topic}?",
                "Inside every bright skyline office, bankers move ledger numbers across digital screens all day.",
                "One smart loophole or interest rule multiplies small deposits exponentially over years.",
                "Servers track every billion flowing behind sleek vault controls across global markets.",
                "News anchors unpack the surprising math on live television while investors watch closely.",
                "And that hidden ledger rule shapes almost every dollar inside your pocket today.",
            ]
        else:
            lines = [
                f"Nobody expected what happened when someone tested {cond}.",
                "Everyone inside the bright office assumed the rules were locked down.",
                "Wait — one clever loophole stacked small numbers faster than anyone tracked.",
                "By midnight duffel bags piled high while alarms stayed silent.",
                "Then bragging on television put every investigator straight on his trail.",
                f"And that is how {cond} flipped an overnight fortune into an unforgettable arrest.",
            ]
    elif re.search(r"\b(usa|united states|america)\b", low) and re.search(r"\b(never|didn'?t|did not|without|no|existed|exist)\b", low):
        lines = [
            "What if the United States of America never existed?",
            "First, North America stays split between British, French, and Spanish colonies.",
            "Without America's revolution, Europe's kings keep power much longer.",
            "In World War Two, Europe faces invasion without American industry.",
            "Without the Manhattan Project, nuclear weapons could fall to rival empires.",
            "Without a Western counterweight, the Soviet Union dominates Eurasia.",
            "No NASA means no Apollo Moon landing—the Soviet flag reaches space first.",
            "Forget the modern internet, GPS, and smartphones from Silicon Valley.",
            "No Hollywood blockbusters, jazz, rock, or global American pop culture.",
            "Global trade never runs on the dollar—Asian and European banks lead.",
            "Billions of lives unfold under completely different borders, laws, and languages.",
            "One missing country in 1776 rewrites almost every corner of modern life.",
        ]
    elif re.search(r"\b(mughals?|babur|panipat|1526|akbar|aurangzeb|taj mahal)\b", low):
        lines = [
            "What if Babur's Mughal army never invaded India back in 1526?",
            "First, iconic marble monuments like the Taj Mahal never get built.",
            "Instead, Rajput alliances, the Delhi Sultanate, and southern kings hold power.",
            "Golden Rajput sandstone palaces and tall Chola temples rule every royal courtyard.",
            "Indian artisans still generate 25 percent of world GDP through fine textiles.",
            "Step onto busy city streets today and Indian cuisine changes completely.",
            "Inside warm living rooms, dishes like spiced biryani and samosas transform forever.",
            "On live television, historians show how northern speech drops Persian loanwords.",
            "Across open ocean waters, strong Indian navies guard vital coastal ports.",
            "Along high Himalayan mountain peaks, northern rulers guard fertile river plains.",
            "Still, fractured rival kingdoms soon give European East India ships an opening.",
            "Inside European trade offices, charters race to grab Indian cotton treaties.",
            "Unless strong Maratha stone fortresses modernize fast and halt European colonial rule.",
            "Stopping one battle in 1526 rewrites five full centuries of modern history.",
        ]
    elif re.search(r"\b(rome|roman|caesar|augustus|colosseum|pantheon|byzantine)\b", low) and re.search(r"\b(concrete|cement|pantheon|aqueduct\w*|survive\w*|engineer\w*|road\w*|dome|pozzolana|harbor\w*|arch\w*)\b", low):
        lines = [
            f"{topic}?" if is_q else "Modern concrete cracks in decades — Roman concrete has lasted over 2,000 years.",
            "Roman builders mixed volcanic pozzolana ash with quicklime while the mortar was still blazing hot.",
            "That hot mixing left tiny white lime clasts locked silently inside ancient walls and harbors.",
            "Whenever rainwater sneaks into a crack, calcium dissolves and recrystallizes to seal the gap shut.",
            "The Pantheon's unreinforced concrete dome still spans 43 meters with zero modern steel rebar.",
            "Ancient engineers accidentally invented self-healing stone that actually gets stronger with time.",
        ]
    elif re.search(r"\b(rome|roman|caesar|augustus|colosseum|byzantine)\b", low):
        lines = [
            "What if the Roman Empire never collapsed in 476 AD?",
            "Instead of fracturing into feudal kingdoms, Rome holds a unified empire stretching from Britain to the Nile.",
            "Engineers keep extending stone aqueducts, paved highways, and concrete harbors across every province.",
            "Under the Pantheon's dome and across the Roman Senate, Latin stays Europe's single language of law and science.",
            "Constantinople remains the rich crossroads linking Mediterranean ships straight into Asian silk routes.",
            "Without a thousand-year medieval split, an industrial revolution could arrive centuries ahead of schedule.",
            "One surviving empire rewrites modern borders, languages, architecture, and global technology forever.",
        ]
    elif re.search(r"\b(japan|japanese|tokyo|samurai|kyoto|shogun)\b", low) and re.search(r"\b(never|didn'?t|did not|without|no|existed|exist|vanish\w*|disappear\w*)\b", low):
        lines = [
            "What if Japan never existed on the Pacific map?",
            "First, the volcanic archipelago off East Asia vanishes, reshaping Pacific currents and maritime trade.",
            "Centuries of samurai craft, Kyoto temples, and woodblock art never influence global design.",
            "Modern manufacturing loses pioneers behind bullet trains, precision robotics, and everyday electronics.",
            "Global pop culture disappears overnight without anime, manga, and classic Japanese video games.",
            "Major shipping lanes from Korea, China, and North America rewire across an open Pacific Ocean.",
            "One island nation missing changes technology, storytelling, food, and Asian history forever.",
        ]
    elif re.search(r"\b(japan|japanese|tokyo|samurai|kyoto|shogun)\b", low):
        lines = [
            f"{topic}?" if is_q else f"Here is how Japan rebuilt into an unstoppable global powerhouse.",
            "In 1603 Japan sealed its borders for over 200 years, perfecting unmatched artisan craft.",
            "After 1945 engineers turned scarce resources into hyper-efficient factories and quality systems.",
            "By 1964 Japan launched Shinkansen bullet trains racing past 320 km/h with near-zero delays.",
            "Today precision robotics, semiconductors, and beloved global culture anchor Tokyo's economy.",
            "Centuries of discipline turned one small island nation into a blueprint for modern innovation.",
        ]
    elif re.search(r"\b(bitcoin|crypto\w*|blockchain|ledger|ethereum|satoshi|decentralized)\b", low):
        lines = [
            f"{topic}?" if is_q else "Bitcoin quietly reinvented money without asking any bank for permission.",
            "In 2008 a mysterious whitepaper proposed peer-to-peer digital cash under the name Satoshi Nakamoto.",
            "Instead of one central bank, thousands of servers verify every block inside a public ledger.",
            "Its hard supply cap stops at 21 million coins, making inflation mathematically impossible.",
            "From buying pizza in 2010 to trillion-dollar global markets, adoption rewired modern finance.",
            "One cryptographic rule now lets strangers transfer value across borders in minutes.",
        ]
    elif re.search(r"\b(egypt|egyptian|pharaoh|pyramid|giza|nile|cleopatra)\b", low):
        lines = [
            f"What if ancient Egypt never rose along the Nile?",
            "Without the Nile's annual flood farming, one of Earth's earliest superpowers never feeds millions.",
            "The Great Pyramid of Giza, Luxor temples, and painted royal tombs never stand against the desert.",
            "Early papyrus scrolls, hieroglyphic records, and solar calendars vanish from human memory.",
            "Mediterranean kingdoms lose a vital grain hub, Alexandria's great library, and Red Sea trade gates.",
            "One missing river civilization delays engineering, medicine, astronomy, and writing across the ancient world.",
        ]
    elif re.search(r"\b(empire\w*|dynast\w*|kingdom\w*|invad\w*|invasion|conquer\w*|ottoman|ashoka|maurya|history|ancient|colonial)\b", low):
        if is_q:
            lines = [
                f"{topic}?",
                "Ancient maps shift first as key borders, capitals, and caravan crossroads redraw overnight.",
                "Monuments, citadels, and royal courts that anchored centuries of power vanish from skylines.",
                "Rival fleets and kingdoms rush to claim open harbors, sea lanes, and trade monopolies.",
                "Languages, architecture, and laws evolve down a completely different historical path.",
                "One turning point centuries ago echoes straight into the world we live in today.",
            ]
        else:
            lines = [
                f"Wait — imagine how world history shifts the moment {cond}.",
                "On historical maps, familiar empire borders fracture before their defining conquest.",
                "Landmark stone monuments and royal capitals vanish from skylines across entire regions.",
                "Instead, rival kingdoms expand maritime trade routes along open ocean harbors.",
                "Across modern cities, languages, cuisines, and cultural traditions diverge completely.",
                "Centuries of treaties, alliances, and borders reorganize around a new balance of power.",
                f"Turns out {cond} rewrites art, science, and everyday life across the globe.",
            ]
    elif re.search(r"\b(dinosaur\w*|asteroid\w*|meteor\w*|extinct\w*|jurassic|cretaceous)\b", low):
        if is_q:
            lines = [
                f"{topic}?",
                "Sixty-six million years ago a city-sized asteroid raced toward Earth across deep outer space.",
                "Slamming into ocean waters sent shockwaves tearing around coastal shelves in slow motion.",
                "Massive ash clouds rose above jagged mountain ranges and blocked sunlight for entire winters.",
                "Inside Earth science labs, fossil layers confirm how fast global ecosystems collapsed underground.",
                "Wait — without that single cosmic strike, giant reptiles might still walk Earth today.",
            ]
        else:
            lines = [
                f"Wait — imagine our world today if {cond} had completely missed.",
                "Out in deep outer space, a ten-kilometer asteroid curves cleanly past orbit.",
                "Along prehistoric ocean shorelines, giant marine creatures thrive beneath warm skies.",
                "Across volcanic mountain ridges, towering dinosaurs keep ruling lush inland jungles.",
                "Inside natural science labs, evolutionary models show small mammals staying underground.",
                "News anchors on television show why modern cities might never have existed.",
            ]
    elif re.search(r"\b(india|indian|bharat)\b", low) and re.search(r"\b(never|didn'?t|did not|without|no|existed|exist|vanish\w*|disappear\w*)\b", low):
        lines = [
            "What if India the country suddenly never existed on the world map?",
            "First, South Asia's map breaks open and 1.4 billion lives disappear from global history.",
            "Ancient scholars never pass the concept of zero and decimal math to the rest of Earth.",
            "Iconic marble monuments like the Taj Mahal and carved temples never rise on the skyline.",
            "Global spice trade and Indian Ocean maritime routes collapse across Asia and Europe.",
            "No ISRO means nobody lands near the Moon's south pole on a shoestring budget.",
            "Inside global tech offices and hospitals, millions of engineers, doctors, and vaccines vanish.",
            "One missing nation reshapes math, food, medicine, space travel, and world culture forever.",
        ]
    elif re.search(r"\b(india|indian|bharat)\b", low):
        lines = [
            f"{topic}?" if is_q else f"Here is what makes {topic} reshape the modern world.",
            "Across South Asia's sprawling map, India connects over 1.4 billion people and hundreds of languages.",
            "Historic stone forts, Chola temples, and the Taj Mahal anchor thousands of years of heritage.",
            "Along the Indian Ocean coastline, maritime trade links spice, textile, and tech hubs worldwide.",
            "In space, ISRO sends low-cost rockets all the way to Mars orbit and the Moon's south pole.",
            "Inside global offices and newsrooms, Indian software and medicine drive everyday life across continents.",
        ]
    elif re.search(r"\b(underwater|breathe.*water|ocean\w*|sea|submarine|shark|coral|trench|drown|gills|scuba)\b", low):
        lines = [
            f"{topic}?" if is_q else f"Imagine the second {cond}.",
            "On the coastline, crowds step right into deep blue ocean waves without air tanks.",
            "Under the open sea, explorers swim beside glowing reefs and towering shipwrecks.",
            "Inside marine science labs, pressure gauges show how human lungs absorb dissolved oxygen.",
            "Ocean freighters and coastal cities adapt fast as underwater travel opens wide.",
            "Turns out the deep ocean holds far more room than all dry land combined.",
        ]
    elif re.search(r"\b(bitcoin|crypto\w*|blockchain|ledger|mining|wallet|ethereum|satoshi|decentralized)\b", low):
        lines = [
            f"{topic}?" if is_q else f"Imagine how money shifts the day {cond}.",
            "Instead of one central bank office, thousands of servers verify every transaction together.",
            "Every payment locks inside a public digital chain inside glowing server rooms.",
            "On live television, market analysts track sharp price swings across global exchanges.",
            "Inside skyline finance offices, old ledgers compete against instant borderless transfers.",
            "One mathematical rule quietly lets strangers trade value with zero middleman.",
        ]
    elif re.search(r"\b(ai|artificial intelligence|robot\w*|android|chatbot|automation|neural|algorithm)\b", low):
        lines = [
            f"{topic}?" if is_q else f"Imagine waking up in a world where {cond}.",
            "Inside bright server rooms, neural models process millions of signals every second.",
            "Across busy skyline offices, automated software drafts plans, designs, and code live.",
            "Researchers in the science lab test how fast machine accuracy keeps compounding.",
            "On news broadcasts, anchors debate which everyday jobs vanish and which explode.",
            "One software leap quietly rewrites how humans learn, build, and work forever.",
        ]
    else:
        if style == "zach_3d":
            hook = f"{topic}?" if is_q else f"Have you ever wondered about {cond}?"
            raw_z = subj if is_q else cond
            raw_z = re.sub(r"^(?:does|do|did|is|are|can|will)\s+", "", raw_z, flags=re.I).strip()
            zoom_subj = raw_z if (raw_z and len(raw_z.split()) <= 5) else "the point of impact"
            lines = [
                hook,
                "At first glance, the simple explanation seems completely obvious.",
                f"But when you zoom closer into {zoom_subj}, the physics flips completely.",
                "Hidden forces build up rapidly inside the science lab at the moment of impact.",
                "Slowing time down reveals how energy redirects cleanly across the system.",
                "And that hidden chain reaction is the real scientific reason behind it.",
            ]
        else:
            if is_q:
                hook_line = f"{topic} — the real answer is more surprising than most people expect."
                payoff_line = f"That is how one decisive shift around {subj} reshapes everything around it."
                lines = [
                    hook_line,
                    f"Start by zooming out on the bigger picture behind {subj} and how it connects the world.",
                    "Early decisions set off a chain reaction that few people noticed at the time.",
                    "Trade, technology, and daily habits gradually bend around the new reality.",
                    "Over decades, small compounding differences turn into completely different skylines and cultures.",
                    payoff_line,
                ]
            elif had_cond or re.search(r"\b(didn'?t exist|never existed|vanish\w*|disappear\w*|without)\b", low):
                hook_line = f"What would actually happen if {cond}?"
                payoff_line = f"One huge shift like that ripples across history, science, and everyday life."
                lines = [
                    hook_line,
                    "Zoom out on the map first — borders, harbors, and trade routes immediately redraw.",
                    "Cities, industries, and cultures built around that link are forced to reinvent themselves.",
                    "Rival innovators and powers move fast to claim the open space left behind.",
                    "Decades later, the languages, technology, and skylines we know look unrecognizable.",
                    payoff_line,
                ]
            else:
                hook_line = f"Most people miss the real story behind {topic}."
                payoff_line = f"Once you trace {subj}, the whole picture clicks into focus."
                lines = [
                    hook_line,
                    f"Zoom out on the core forces driving {subj} beneath the surface.",
                    "Early breakthroughs and trade-offs quietly lock in the path ahead.",
                    "Over time, those effects compound across cities, science, and daily life.",
                    "Looking closely reveals why this single idea shaped so much of the modern world.",
                    payoff_line,
                ]
    return lines[:n_beats]


def _build_scene_image_query(line: str, idx: int, topic_low: str) -> tuple[str, str, str]:
    """Generate unique high-res photo/painting search queries and cinematic AI prompt for any scene."""
    low = line.lower()
    motions = ("zoom_in", "pan_right", "zoom_out", "pan_left", "tilt_up", "drift")
    motion = motions[idx % len(motions)]
    ai_prompt = f"photorealistic cinematic documentary photography, {line}, dramatic natural lighting, 35mm film lens, ultra detailed, no text, no watermark"

    # Pinpoint curated unique historical photography/painting queries ONLY when topic is actually about Mughal India
    is_mughal_topic = bool(re.search(r"\b(mughals?|babur|panipat|1526|akbar|aurangzeb|taj mahal)\b", topic_low))
    if is_mughal_topic:
        if re.search(r"\b(babur|khyber)\b", low):
            return "Babur Mughal emperor painting|Khyber Pass mountains|Mughal miniature army", ai_prompt, motion
        if "taj mahal" in low:
            return "Taj Mahal sunrise Agra|Taj Mahal reflection Yamuna", ai_prompt, motion
        if re.search(r"\b(rajput alliances|delhi sultanate|southern kings)\b", low):
            return "Amer Fort Jaipur Rajasthan|Qutb Minar Delhi|Hampi Vijayanagara ruins", ai_prompt, motion
        if re.search(r"\b(chola temples|sandstone palaces)\b", low):
            return "Brihadeeswarar Temple Thanjavur|Hawa Mahal Jaipur palace", ai_prompt, motion
        if re.search(r"\b(world gdp|fine textiles|artisans)\b", low):
            return "Indian spice market bazaar|Banarasi silk textiles India", ai_prompt, motion
        if re.search(r"\b(city streets|indian cuisine)\b", low):
            return "Old Delhi Chandni Chowk street|Indian street food market", ai_prompt, motion
        if re.search(r"\b(biryani|samosas)\b", low):
            return "Hyderabadi biryani|Indian samosa food", ai_prompt, motion
        if re.search(r"\b(persian loanwords|northern speech|television)\b", low):
            return "Sanskrit palm leaf manuscript|Devanagari antique manuscript India", ai_prompt, motion
        if re.search(r"\b(indian navies|coastal ports)\b", low):
            return "Traditional Indian wooden dhow sailing ship|Arabian Sea sailing boat", ai_prompt, motion
        if re.search(r"\b(himalayan mountain|fertile river)\b", low):
            return "Himalayas glacial river valley|Ladakh green mountain valley", ai_prompt, motion
        if re.search(r"\b(east india ships|fractured rival)\b", low):
            return "East Indiaman sailing ship painting|17th century tall ship ocean", ai_prompt, motion
        if re.search(r"\b(trade offices|cotton treaties)\b", low):
            return "Antique maritime map compass|Old parchment scroll wax seal", ai_prompt, motion
        if re.search(r"\b(maratha stone fortresses|colonial rule)\b", low):
            return "Sindhudurg Fort Maharashtra|Raigad Fort Maratha|Murud Janjira fort", ai_prompt, motion
        if re.search(r"\b(stopping one battle|1526 rewrites)\b", low):
            return "Historical map of India 1600|Mughal Empire map 1526|Red Fort Delhi ramparts", ai_prompt, motion

    # Pinpoint curated unique queries for Vikings / Norse topics
    if re.search(r"\b(vikings?|norse|vinland|leif erikson|longship|anse aux meadows)\b", topic_low):
        if re.search(r"\b(longship|ships?|atlantic|sailed|crossed|ocean|icy)\b", low):
            return "Viking ship|Oseberg ship|Norwegian fjord", ai_prompt, motion
        if re.search(r"\b(settlement|meadows|anse|village|houses?|colony|linked)\b", low):
            return "L'Anse aux Meadows|Viking ring fortress|Borg Viking Museum", ai_prompt, motion
        if re.search(r"\b(map|europe|america|columbus|routes?|trade)\b", low):
            return "Viking expansion map|Vinland Map|Medieval nautical chart", ai_prompt, motion
        viking_pool = [
            "Viking ship|Norwegian fjord",
            "Oseberg ship|Viking Age",
            "L'Anse aux Meadows|Newfoundland coast",
            "Runestone|Norse mythology",
            "Borg Viking Museum|Norwegian coast",
        ]
        return viking_pool[idx % len(viking_pool)], ai_prompt, motion

    # Pinpoint curated unique queries for Japan topics
    if re.search(r"\b(japan|samurai|kyoto|shogun|tokyo)\b", topic_low):
        jp_pool = [
            "Mount Fuji Kawaguchiko|Lake Kawaguchi Fuji",
            "Samurai armor|Himeji Castle",
            "Fushimi Inari-taisha|Torii gate Kyoto",
            "Tokyo skyline night|Shinkansen bullet train",
            "Edo period map Japan|Arashiyama bamboo grove",
        ]
        return jp_pool[idx % len(jp_pool)], ai_prompt, motion

    # Pinpoint curated unique queries for Roman Empire / Roman concrete topics
    if re.search(r"\b(roman|rome|caesar|augustus|colosseum|pantheon|byzantine)\b", topic_low):
        if re.search(r"\b(concrete|cement|pantheon|aqueduct\w*|survive\w*|engineer\w*|dome|harbor\w*|arch\w*)\b", topic_low):
            rome_eng_pool = [
                "Pantheon Rome oculus|Pantheon Rome dome",
                "Roman aqueduct Pont du Gard|Segovia aqueduct Spain",
                "Colosseum Rome interior|Trajan's Market Rome",
                "Opus caementicium Roman concrete|Baths of Caracalla Rome",
                "Pantheon Rome facade|Roman Forum ruins",
                "Pont du Gard France|Diocletian's Palace Split",
            ]
            return rome_eng_pool[idx % len(rome_eng_pool)], ai_prompt, motion
        rome_pool = [
            "Colosseum|Roman Forum",
            "Roman Empire map|Roman Republic",
            "Pantheon Rome|Arch of Constantine",
            "Roman aqueduct|Pont du Gard",
            "Roman Forum ruins|Baths of Caracalla",
            "Constantinople|Hagia Sophia",
            "Roman Senate|Justinian I",
            "Trevi Fountain|St. Peter's Basilica",
        ]
        return rome_pool[idx % len(rome_pool)], ai_prompt, motion

    # Pinpoint curated unique queries for India alternate history (real photos/paintings matching every line)
    if "india the country suddenly never existed" in low or "india didn't exist" in low:
        return "Geography of India|India Gate", ai_prompt, motion
    if "1.4 billion lives" in low or "south asia's map" in low:
        return "Mumbai skyline|India Gate New Delhi", ai_prompt, motion
    if "zero and decimal math" in low or "ancient scholars" in low:
        return "Bakhshali manuscript|Aryabhata", ai_prompt, motion
    if "taj mahal and carved temples" in low:
        return "Taj Mahal|Brihadeeswarar Temple", ai_prompt, motion
    if "indian ocean maritime routes" in low or "global spice trade" in low:
        return "Dhow sailing ship|Indian spices market", ai_prompt, motion
    if "isro" in low or "moon's south pole" in low:
        return "LVM3|Satish Dhawan Space Centre|PSLV", ai_prompt, motion
    if "engineers, doctors, and vaccines" in low:
        return "Bengaluru skyline|Vaccine vial laboratory", ai_prompt, motion
    if "missing nation reshapes" in low:
        return "Earth at night NASA|Blue Marble Earth space", ai_prompt, motion

    # Universal topic visual queries (pinpoint high-res curated photography!)
    if re.search(r"\b(?:black\s*holes?|event horizon|singularity|relativity|spacetime)\b", topic_low):
        bh_pool = [
            "Event Horizon Telescope M87|Black hole",
            "Sagittarius A*|Milky Way galactic center",
            "Hubble Ultra Deep Field|Deep space galaxies",
            "Gravitational lens Hubble|Einstein ring galaxy",
            "Accretion disk black hole|Interstellar space nebula",
            "ESO Very Large Telescope|Chandra X-ray Observatory",
        ]
        return bh_pool[idx % len(bh_pool)], ai_prompt, motion
    if re.search(r"\b(?:super)?volcan\w*\b|\b(?:lava|magma|eruption|caldera)\b", topic_low):
        v_pool = [
            "Volcano eruption lava night|Kilauea lava flow",
            "Tectonic plates map|Mount St Helens volcano",
            "Mount Etna eruption smoke|Iceland volcano Fagradalsfjall",
            "Seismograph earthquake wave|Volcanic crater magma",
            "Mount Vesuvius Pompeii|Yellowstone Grand Prismatic",
            "Earth crust geology|Active volcano plume",
        ]
        return v_pool[idx % len(v_pool)], ai_prompt, motion
    if re.search(r"\b(bitcoin|crypto\w*|blockchain|satoshi)\b", topic_low):
        b_pool = [
            "Bitcoin physical coin|Cryptocurrency hardware",
            "Satoshi Nakamoto whitepaper|Data center server rack",
            "Server room racks glowing|Network cables fiber optic",
            "New York Stock Exchange|Wall Street trading floor",
            "Global digital finance|Microchip processor silicon",
            "Earth night lights NASA|Tokyo financial district night",
        ]
        return b_pool[idx % len(b_pool)], ai_prompt, motion
    if re.search(r"\b(brain|neuron|synapse|memory|neuro\w*)\b", topic_low):
        br_pool = [
            "Human brain MRI scan|Brain anatomy model",
            "Neuron synapse fluorescence|Cerebral cortex MRI",
            "EEG brain waves medical|Neuroscience laboratory",
            "Human eye retina optic|Brain scan radiology",
            "Sleep study polysomnography|Milky Way neural network",
        ]
        return br_pool[idx % len(br_pool)], ai_prompt, motion
    if re.search(r"\b(internet|server\w*|algorithm|software|artificial intelligence)\b", topic_low):
        it_pool = [
            "Submarine communications cable|Data center corridor",
            "Server rack fiber optic|Supercomputer facility",
            "Silicon Valley headquarters|Microprocessor wafer",
            "Network operations center|Global internet map",
            "Fiber optic glowing strands|Quantum computer IBM",
            "Earth night lights space|Tokyo Shibuya night",
        ]
        return it_pool[idx % len(it_pool)], ai_prompt, motion
    if re.search(r"\b(coral|reef|shipwreck|glowing reef)\b", low):
        return "Coral reef underwater|Shipwreck underwater ocean", ai_prompt, motion
    if re.search(r"\b(breathe underwater|dissolved oxygen|scuba)\b", low):
        return "Scuba diver underwater ocean|Blue ocean underwater rays", ai_prompt, motion

    # Pinpoint curated unique queries for USA alternate history
    if "united states of america never existed" in low:
        return "Statue of Liberty New York sunrise|Manhattan skyline dramatic dawn", ai_prompt, motion
    if "north america stays split" in low:
        return "North America map 1750|Colonial America historical map", ai_prompt, motion
    if "europe's kings" in low:
        return "Palace of Versailles Hall of Mirrors|Bastille Paris painting", ai_prompt, motion
    if "world war two" in low:
        return "Normandy D-Day landing 1944|London Blitz 1940 historical", ai_prompt, motion
    if "manhattan project" in low:
        return "Trinity nuclear test explosion|Atomic explosion mushroom cloud", ai_prompt, motion
    if "soviet union dominates" in low:
        return "Red Square Moscow night|Berlin Wall 1989 historical", ai_prompt, motion
    if "apollo moon landing" in low:
        return "Apollo 11 Moon surface astronaut|Saturn V rocket launch", ai_prompt, motion
    if "silicon valley" in low:
        return "Server room|Data center|Microprocessor", ai_prompt, motion
    if "hollywood blockbusters" in low:
        return "Hollywood Sign|Jazz saxophone", ai_prompt, motion
    if "never runs on the dollar" in low:
        return "Container ship ocean port aerial|US dollar banknotes macro", ai_prompt, motion
    if "different borders, laws" in low:
        return "Earth night lights from space|Antique world globe library", ai_prompt, motion
    if "1776 rewrites" in low:
        return "Declaration of Independence painting Trumbull|Independence Hall Philadelphia sunset", ai_prompt, motion

    # Universal topic-anchored keyword extraction for ANY other topic (avoid generic verbs & repeated photos!)
    stop = {
        "the", "and", "that", "with", "from", "into", "about", "what", "when", "where",
        "would", "could", "should", "never", "still", "every", "turns", "their", "there",
        "inside", "across", "along", "behind", "through", "before", "after", "really",
        "imagine", "first", "instead", "today", "tomorrow", "completely", "forever",
        "seconds", "minutes", "hours", "years", "year", "people", "world", "things", "something",
        "wait", "global", "history", "shifts", "split", "second", "classic", "iconic",
        "strategic", "major", "rival", "alternate", "rewrites", "centuries", "everyday",
        "life", "earth", "busy", "modern", "entire", "local", "prosperous", "didn", "existed",
        "exist", "fell", "fall", "without", "happens", "happened", "live", "trace", "balance",
        "stayed", "stay", "have", "been", "were", "they", "them", "this", "these", "those",
        "around", "called", "linked", "became", "come", "came", "went", "made", "make",
        "thousand", "hundred", "million", "billion", "crossed", "left", "kept", "keep",
        "start", "zooming", "early", "decisions", "noticed", "bigger", "picture", "answer",
        "surprising", "most", "explain", "actually", "deep", "underneath", "slowly",
        "builds", "nobody", "ready", "scientists", "watched", "over", "decades", "small",
        "compounding", "differences", "different", "landmark", "royal", "capitals",
        "here", "shows", "show", "makes", "very", "just", "only", "also", "even", "much",
    }
    topic_toks = [w for w in re.sub(r"[^\w\s]", " ", topic_low).split() if len(w) > 3 and w not in stop]
    anchor_phrase = " ".join(topic_toks[:2]) if len(topic_toks) >= 2 else (topic_toks[0] if topic_toks else "")
    anchor = topic_toks[0] if topic_toks else ""
    line_clean = re.sub(r"[^\w\s']", " ", line)
    proper = [w for w in line_clean.split() if len(w) > 3 and w[0].isupper() and w.lower() not in stop and w.lower() != anchor]
    toks = [w for w in line_clean.split() if len(w) > 3 and w.lower() not in stop and w.lower() != anchor]
    picked = list(dict.fromkeys((proper[:2] + toks[:3])))[:3]
    if anchor_phrase and picked:
        primary = f"{anchor_phrase} {picked[0]}" if picked[0].lower() not in anchor_phrase.lower() else anchor_phrase
        secondary = " ".join(picked[:2]) if len(picked) >= 2 else anchor_phrase
    elif anchor_phrase:
        primary = anchor_phrase
        secondary = anchor or anchor_phrase
    elif picked:
        primary = " ".join(picked[:2]) if len(picked) >= 2 else picked[0]
        secondary = picked[0]
    else:
        primary = topic_low[:40]
        secondary = primary
    return f"{primary}|{secondary}", ai_prompt, motion


def _build_ai_director_prompt(topic: str, style: str, target_seconds: int) -> str:
    n_scenes = max(8, min(16, round(target_seconds / 2.5))) if style == "rick_2d" else max(5, min(9, round(target_seconds / 4.5)))
    if style == "zach_3d":
        style_desc = "a crisp, punchy 3D science/engineering explainer short (hook question, common misconception, 'But' twist, exact physical/scientific mechanism with real numbers/facts, satisfying payoff)"
    elif style == "kinetic":
        style_desc = "a fast-paced visual motion-graphics explainer short packed with surprising real facts, numbers, and clear takeaways"
    else:
        style_desc = (
            "a fast-cut @ricksclips3000-style 3D animated narrative short with STRONG visual cause-and-effect continuation across shots: "
            "weird hook + paradox question ('Wait, why...?'), visual proof shot, escalation with recurring prop, "
            "fatal flaw/bragging beat, two-character reaction/monitor reveal, and ironic payoff line"
        )

    if style == "realistic_doc":
        n_doc = max(6, min(9, round(target_seconds / 5.0)))
        return (
            f'Create a JSON object {{"scenes": [...]}} with exactly {n_doc} gripping documentary beats about: "{topic}".\n'
            "Style: crisp Vox / Johnny Harris / Netflix documentary narration — vivid, factually grounded, flowing continuously from sentence to sentence.\n"
            "Rules:\n"
            f'- Stay 100% specific to "{topic}". Use real names, places, dates, monuments, inventions, and numbers.\n'
            "- NEVER write filler clichés like 'news anchors on television' or 'trade offices' unless genuinely relevant.\n"
            "- Each beat MUST be strictly ONE crisp spoken sentence of 10-16 words (no trailing word-count numbers, no hashtags, no emojis).\n"
            "- For EVERY scene include:\n"
            '  * "narration": string (ONE spoken sentence)\n'
            '  * "image_query": string (concrete, unambiguous 2-4 word Wikipedia landmark/artifact/painting title, e.g. "Colosseum", "Pont du Gard", "Viking ship", "L\'Anse aux Meadows" — avoid abstract phrases like "Viking Spirit" or medical close-ups)\n'
            '  * "motion": one of ["zoom_in","pan_right","zoom_out","pan_left","tilt_up","drift"]\n'
            "Return ONLY valid JSON."
        )

    bgs = '["history_map","heritage_monument","mirror_room","bakery_shop","eye_optics","wave_physics","blind_street","rain_thermal","modern_lounge","street","skyline_office","bright_office","tv","lab","space","ocean","mountain","city_night","office","house","police","jail","atm_insert","server_room","airplane"]' if style == "rick_2d" else '["history_map","heritage_monument","street","office","lab","space","ocean","mountain","stage","city_night","airplane","airport","studio_blue"]'
    cams = '["wide","medium","close_up","push","pull","low_angle","over_shoulder","orbit","pan_right","dolly_shock","crane","floor_pov","dash_pov","atm_close"]' if style == "rick_2d" else '["wide","medium","closeup","zoom_in","zoom_out","pan_right","pan_left","shake","slow_mo"]'
    return (
        f'Create a JSON object {{"scenes": [...]}} with exactly {n_scenes} brisk beats for {style_desc} about: "{topic}".\n'
        "Rules:\n"
        f'- Stay 100% faithful to the actual topic "{topic}". NEVER force ATM, bank, prison, night-vision clocks, or crime tropes unless "{topic}" is actually about money, night vision, or crime.\n'
        "- Pick FRESH topic-matching interactive 3D sets (history_map, heritage_monument, mirror_room, eye_optics, wave_physics, bakery_shop, blind_street, rain_thermal, modern_lounge, street, skyline_office, bright_office, tv, lab, space, ocean, mountain) — never repeat the same set consecutively.\n"
        "- Every narration line MUST be punchy, continuous spoken English (7-14 words per beat) flowing naturally from beat to beat without gaps.\n"
        "- Include literal cause-and-effect physical actions (snapping to vanish in mirror, photon rays missing transparent retina, blind collision recoil, empty solid hoodie walking, rain splashing around shape).\n"
        "- Each scene object MUST contain these keys:\n"
        '  * "narration": string (spoken line)\n'
        f'  * "background": one of {bgs}\n'
        f'  * "camera": one of {cams}\n'
        '  * "action": one of ["talk","walk","run","point","slap","sit","cheer","panic","swipe"]\n'
        '  * "emotion": one of ["neutral","happy","smirk","laughing","angry","shocked","sad","serious","squint"]\n'
        '  * "pose": one of ["","point_up","brag_talk","ask_question","angry_fists","arms_up","seated","hold_phone","snap_vanish","sneak_tiptoe","grope_blind","stumble_bump","cover_eyes","flick_switch","shine_light","step_over","hold_bag"]\n'
        '  * "invisible": false, "fade", "ghost", or "hollow_clothes" (use only when character turns/is invisible or empty clothes stay solid)\n'
        '  * "two_chars": boolean (true when two characters react together)\n'
        '  * "hand_prop": one of ["none","phone","laptop","clipboard","donut","coffee","mic","ramen","flashlight","trash_bag","car","card","cash","champagne","duffel"]\n'
        '  * "props": array of 1-2 items from ["phone","laptop","clipboard","chart","brain","heart","donut","coffee","mic","flashlight","car","rocket","planet","airplane","cash_stack","duffel","card"]\n'
        '  * "callout": "" or short visual badge if critical\n'
        "Return ONLY valid JSON."
    )


def _extract_json_scenes(raw_text: str) -> list[dict[str, Any]] | None:
    text = (raw_text or "").strip()
    if not text:
        return None
    try:
        data = json.loads(text)
    except Exception:
        m = re.search(r"(\{.*\}|\[.*\])", text, re.S)
        if not m:
            return None
        try:
            data = json.loads(m.group(1))
        except Exception:
            return None
    if isinstance(data, dict) and isinstance(data.get("scenes"), list) and len(data["scenes"]) >= 3:
        return data["scenes"]
    if isinstance(data, list) and len(data) >= 3:
        return data
    return None


def _try_cloud_api_director(prompt: str, style: str, target_seconds: int, byok_keys: dict[str, str] | None = None) -> list[dict[str, Any]] | None:
    bk = byok_keys or {}
    sys_prompt = _build_ai_director_prompt(prompt, style, target_seconds)
    openai_key = (bk.get("openai_key") or os.environ.get("OPENAI_API_KEY", "")).strip()
    if openai_key:
        base_url = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
        model = os.environ.get("OPENAI_MODEL", "gpt-4o-mini")
        try:
            r = httpx.post(
                f"{base_url}/chat/completions",
                headers={"Authorization": f"Bearer {openai_key}"},
                json={"model": model, "messages": [{"role": "user", "content": sys_prompt}], "response_format": {"type": "json_object"}},
                timeout=22.0,
            )
            if r.status_code == 200:
                content = r.json()["choices"][0]["message"]["content"]
                scenes = _extract_json_scenes(content)
                if scenes:
                    return scenes
        except Exception:
            pass
    gemini_key = (bk.get("gemini_key") or os.environ.get("GEMINI_API_KEY", "")).strip()
    if gemini_key:
        g_model = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
        try:
            r = httpx.post(
                f"https://generativelanguage.googleapis.com/v1beta/models/{g_model}:generateContent",
                params={"key": gemini_key},
                json={"contents": [{"parts": [{"text": sys_prompt}]}], "generationConfig": {"responseMimeType": "application/json"}},
                timeout=22.0,
            )
            if r.status_code == 200:
                txt = r.json()["candidates"][0]["content"]["parts"][0]["text"]
                scenes = _extract_json_scenes(txt)
                if scenes:
                    return scenes
        except Exception:
            pass
    polli_key = (bk.get("pollinations_key") or os.environ.get("POLLINATIONS_API_KEY", "")).strip()
    if polli_key:
        try:
            r = httpx.post(
                "https://gen.pollinations.ai/v1/chat/completions",
                headers={"Authorization": f"Bearer {polli_key}"},
                json={"model": os.environ.get("POLLINATIONS_MODEL", "openai"), "messages": [{"role": "user", "content": sys_prompt}], "response_format": {"type": "json_object"}},
                timeout=18.0,
            )
            if r.status_code == 200:
                content = r.json()["choices"][0]["message"]["content"]
                scenes = _extract_json_scenes(content)
                if scenes:
                    return scenes
        except Exception:
            pass
    groq_key = (bk.get("groq_key") or os.environ.get("GROQ_API_KEY", "")).strip()
    if groq_key:
        try:
            r = httpx.post(
                "https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization": f"Bearer {groq_key}"},
                json={"model": os.environ.get("GROQ_MODEL", "llama-3.3-70b-versatile"), "messages": [{"role": "user", "content": sys_prompt}], "response_format": {"type": "json_object"}},
                timeout=18.0,
            )
            if r.status_code == 200:
                content = r.json()["choices"][0]["message"]["content"]
                scenes = _extract_json_scenes(content)
                if scenes:
                    return scenes
        except Exception:
            pass
    return None


def _try_free_pollinations(prompt: str, style: str, target_seconds: int) -> list[dict[str, Any]] | None:
    sys_prompt = _build_ai_director_prompt(prompt, style, target_seconds)
    for attempt in range(2):
        try:
            r = httpx.post(
                "https://text.pollinations.ai/openai",
                json={"messages": [{"role": "user", "content": sys_prompt}], "model": "openai"},
                timeout=38.0,
            )
            if r.status_code == 200:
                body = r.json()
                raw = body["choices"][0]["message"]["content"] if isinstance(body, dict) and "choices" in body else r.text
                scenes = _extract_json_scenes(raw)
                if scenes:
                    return scenes
        except Exception:
            if attempt == 0:
                continue
    return None


def _try_ollama(prompt: str, style: str, target_seconds: int, *, fast_only: bool = False) -> list[dict[str, Any]] | None:
    try:
        r = httpx.get("http://127.0.0.1:11434/api/tags", timeout=1.2, trust_env=False)
        if r.status_code != 200:
            return None
        models = r.json().get("models") or []
        if not models:
            return None
        # Prefer compact models (<5 GB) that fit cleanly inside laptop GPU VRAM (RTX 3050 4GB) for ~3-6s generation
        small = [m for m in models if int(m.get("size") or 0) < 5_000_000_000]
        if fast_only and not small:
            return None
        pool = small if small else models
        names = [str(m.get("name") or "") for m in pool if m.get("name")]
        if not names:
            return None
        chosen = next((n for n in names if any(k in n.lower() for k in ("qwen2.5:3b", "llama3.2:3b", "gemma3:4b", "qwen", "llama3.2", "gemma"))), names[0])
        gen = httpx.post(
            "http://127.0.0.1:11434/api/generate",
            json={
                "model": chosen,
                "prompt": _build_ai_director_prompt(prompt, style, target_seconds),
                "format": "json",
                "stream": False,
                "options": {"temperature": 0.65, "num_predict": 950, "num_ctx": 2048},
            },
            timeout=110.0,
            trust_env=False,
        )
        if gen.status_code != 200:
            return None
        scenes = _extract_json_scenes(gen.json().get("response", ""))
        if scenes:
            return scenes
    except Exception:
        return None
    return None


def _try_opencode(prompt: str, style: str, target_seconds: int) -> list[dict[str, Any]] | None:
    exe = shutil.which("opencode")
    if not exe:
        return None
    try:
        proc = subprocess.run(
            [exe, "run", "--auto", "-m", "opencode/deepseek-v4.1-flash-free", _build_ai_director_prompt(prompt, style, target_seconds)],
            capture_output=True, text=True, timeout=22,
        )
        if proc.returncode != 0:
            return None
        m = re.search(r"\{.*\}", proc.stdout, re.S)
        if m:
            parsed = json.loads(m.group(0))
            if isinstance(parsed.get("scenes"), list) and len(parsed["scenes"]) >= 3:
                return parsed["scenes"]
    except Exception:
        return None
    return None


def generate_social_metadata(title_hint: str, transcript_text: str = "") -> dict[str, Any]:
    """Generate viral YouTube Shorts title, Instagram caption, and tags using free AI."""
    ctx = (transcript_text or title_hint).strip()[:900]
    prompt = (
        f'Based on this short video content: "{ctx}"\n'
        'Return ONLY a JSON object with keys:\n'
        '- "title": catchy high-CTR YouTube Shorts title under 65 chars\n'
        '- "caption": engaging 2-line Instagram Reels / YouTube description with 5 relevant hashtags\n'
        '- "tags": array of 6 short SEO tags'
    )
    try:
        r = httpx.post(
            "https://text.pollinations.ai/openai",
            json={"messages": [{"role": "user", "content": prompt}], "model": "openai-fast"},
            timeout=5.0,
        )
        if r.status_code == 200:
            body = r.json()
            txt = body["choices"][0]["message"]["content"] if isinstance(body, dict) and "choices" in body else r.text
            m = re.search(r"\{.*\}", txt, re.S)
            d = json.loads(m.group(0) if m else txt)
            if d.get("title"):
                return d
    except Exception:
        pass
    clean = title_hint.replace("_", " ").strip()[:60] or "Watch Until The End"
    return {
        "title": clean,
        "caption": f"{clean}\n\n#Shorts #Reels #Viral #StoryTime #Facts",
        "tags": ["shorts", "reels", "viral", "animation", "facts"],
    }


def split_script_lines(script: str) -> list[str]:
    raw_lines = [ln.strip() for ln in script.strip().splitlines() if ln.strip()]
    if len(raw_lines) >= 2:
        return raw_lines
    sentences = re.split(r"(?<=[.!?])\s+", script.strip())
    return [s.strip() for s in sentences if s.strip()]


def detect_best_visual_style(prompt: str, script: str = "") -> tuple[str, str]:
    """Context-aware router: choose literal real-scene visuals vs stickman 3D physics."""
    text = f"{prompt} {script}".lower()
    if re.search(r"\b(india|indian|bharat)\b", text) and re.search(r"\b(never|didn'?t|did not|without|no|existed|exist|vanish\w*|disappear\w*)\b", text) and not re.search(r"\b(mughals?|babur|panipat|1526|akbar|aurangzeb)\b", text):
        return "realistic_doc", "Matched India alternate-history topic — routing to Cinema 2.5D Depth-Parallax (pick 3D Animated anytime for custom motion-graphics scenes)."
    if re.search(r"\b(stickman|stick figure|cartoon|doodle|rick clips|domino\w*|atm glitch|bartender|turn\w*\s+invisib|noise[- ]?cancel\w*|gravity reversed)\b", text):
        return "rick_2d", "Matched animated stickman/physics explainer prompt."
    if re.search(r"\b(top \d+|facts?|statistics|stats|percent|vs\.?|versus|ranked|ranking|tips?|habits?|lessons?|money mistakes|comparison|listicle|how much)\b", text):
        return "kinetic", "Matched data/listicle/fact prompt — routing to Kinetic Motion Cards."
    if re.search(r"\b(india|indian|bharat|china|japan|russia|britain|france|germany|brazil|pakistan|europe|africa|asia|country|countries|nation|history|historical|mughal\w*|empire|taj mahal|monument\w*|isro|nasa|moon|mars|underwater|ocean\w*|reef|shipwreck|dinosaur\w*|animal\w*|wildlife|nature|volcano|space|galaxy|bitcoin|crypto|blockchain|economy|documentary|real|realistic|photo|medicine|vaccine|science|climate|food|culture|war|revolution)\b", text):
        return "realistic_doc", "Matched real-world/history/science topic — showing literal scene-by-scene imagery."
    return "realistic_doc", "Defaulting to literal scene-by-scene visuals matching each narrated line."


def compile_storyboard(
    *,
    prompt: str = "",
    script: str = "",
    style: str = "auto",
    aspect: str = "9:16",
    target_seconds: int = 35,
    script_engine: str = "ai_free",
    use_ollama: bool = False,
    use_opencode: bool = False,
    byok_keys: dict[str, str] | None = None,
) -> dict[str, Any]:
    auto_reason = ""
    if style == "auto" or not style:
        style, auto_reason = detect_best_visual_style(prompt, script)
    # Direct 8-scene bespoke 3D animated explainer for "What if India didn't exist?" (no stickmen clutter, no random photos!)
    if style == "rick_2d" and not script.strip() and re.search(r"\b(india|indian|bharat)\b", prompt, re.I) and re.search(r"\b(never|didn'?t|did not|without|no|existed|exist|vanish\w*|disappear\w*)\b", prompt, re.I) and not re.search(r"\b(mughals?|babur|panipat|1526|akbar|aurangzeb)\b", prompt, re.I):
        india_specs = [
            ("What if India the country suddenly vanished off the world map?", "india_map_vanish", "wide", "impact"),
            ("Ancient scholars never give the world zero or the decimal number system.", "india_zero_math", "wide", "bell"),
            ("Iconic monuments like the Taj Mahal never rise on the global skyline.", "india_taj_vanish", "wide", "whoosh"),
            ("Indian Ocean spice trade routes snap between Asia, Arabia, and Europe.", "india_spice_ships", "wide", "slam"),
            ("Without ISRO, nobody lands near the Moon's south pole on a tight budget.", "india_isro_moon", "wide", "whoosh"),
            ("Global tech hubs and hospitals lose millions of engineers and lifesaving vaccines.", "india_tech_health", "wide", "pop"),
            ("Towering Himalayan peaks and great monsoon rivers reshape all of South Asia.", "india_himalaya", "wide", "whoosh"),
            ("One missing nation quietly rewrites math, spice, space, code, and medicine forever.", "india_globe_impact", "wide", "bell"),
        ]
        scenes_i: list[dict[str, Any]] = []
        cur_i = 0.0
        for idx_i, (narr, bg_i, cam_i, sfx_i) in enumerate(india_specs):
            di = round(max(4.0, len(narr.split()) / 2.2), 2)
            scenes_i.append({
                "id": idx_i + 1,
                "start": round(cur_i, 2),
                "end": round(cur_i + di, 2),
                "duration": di,
                "narration": narr,
                "background": bg_i,
                "characters": [],
                "props": [],
                "callout": "",
                "camera": cam_i,
                "slow_mo": False,
                "sfx": sfx_i,
                "sfx_file": SFX_MAP.get(sfx_i, "metalclick.ogg"),
            })
            cur_i += di
        return {
            "title": prompt.strip()[:60] or "What if India didn't exist?",
            "style": "rick_2d",
            "aspect": aspect,
            "fps": 24,
            "duration": round(cur_i, 2),
            "ai_powered": True,
            "auto_reason": auto_reason or "Matched bespoke 3D animated India explainer (zero random photos).",
            "scenes": scenes_i,
        }

    # Direct 12-scene physics-choreographed stickman showcase for "What if USA didn't exist?"
    if style == "rick_2d" and not script.strip() and re.search(r"\b(usa|united states|america)\b", prompt, re.I) and re.search(r"\b(never|didn'?t|did not|without|no|existed|exist)\b", prompt, re.I):
        usa_specs = [
            ("What if the United States suddenly vanished off the map?", "usa_shatter", "wide", "impact", "panic", "shocked", "arms_up", "#3b82f6", "hoodie", None),
            ("Britain, France, and Spain slam their flags down and split North America.", "usa_colonies", "wide", "slam", "walk", "smirk", "point_up", "#dc2626", "suit", "trio"),
            ("Without the American Revolution, Europe's kings keep their crowns and power.", "usa_monarchy", "orbit", "bell", "talk", "smirk", "brag_talk", "#7f1d1d", "suit", None),
            ("In World War Two, Europe takes the hits with zero American factories.", "usa_ww2", "wide", "impact", "panic", "shocked", "cover_eyes", "#475569", "hoodie", None),
            ("Without the Manhattan Project, rival empires trigger a deadly nuclear chain reaction.", "usa_nuke", "wide", "alert", "panic", "shocked", "cover_eyes", "#e2e8f0", "suit", None),
            ("One push lets the Soviet Union knock over Europe like giant dominoes.", "usa_soviet", "wide", "slam", "run", "shocked", "arms_up", "#3b82f6", "hoodie", None),
            ("No NASA means the red rocket launches first while America stays grounded.", "usa_space", "wide", "whoosh", "point", "shocked", "point_up", "#0ea5e9", "suit", None),
            ("GPS satellites drop out of orbit and smartphones go completely dead.", "usa_tech", "wide", "glass", "panic", "shocked", "arms_up", "#6366f1", "hoodie", None),
            ("Hollywood spotlights blow out—leaving film reels and vinyl crashing to the floor.", "usa_culture", "wide", "pop", "talk", "sad", "ask_question", "#ec4899", "hoodie", None),
            ("Global trade tips off the dollar scale, sending rival gold soaring.", "usa_dollar", "wide", "metal", "panic", "shocked", "arms_up", "#166534", "suit", None),
            ("Borders, laws, and alliances rearrange across a completely different spinning globe.", "usa_globe", "orbit", "bell", "point", "serious", "point_up", "#f59e0b", "hoodie", None),
            ("One missing domino in 1776 rewrites all of modern history.", "usa_domino1776", "wide", "slam", "slap", "smirk", "point_up", "#3b82f6", "hoodie", None),
        ]
        scenes_u: list[dict[str, Any]] = []
        cur_u = 0.0
        for idx_u, (narr, bg_u, cam_u, sfx_u, act_u, emo_u, pose_u, col_u, ward_u, multi_u) in enumerate(usa_specs):
            du = round(max(2.6, len(narr.split()) / 3.0), 2)
            if multi_u == "trio":
                chars_u = [
                    {"id": "uk", "name": "Britain", "color": "#dc2626", "shirt": "#dc2626", "wardrobe": "suit", "hair_style": "parted", "pose": "point_up", "hand_prop": "none", "x": 0.30, "y": 0.0, "z": 0.15, "facing": 1, "action": "walk", "emotion": "smirk"},
                    {"id": "fr", "name": "France", "color": "#2563eb", "shirt": "#2563eb", "wardrobe": "suit", "hair_style": "parted", "pose": "brag_talk", "hand_prop": "none", "x": 0.50, "y": 0.0, "z": 0.15, "facing": 1, "action": "talk", "emotion": "happy"},
                    {"id": "es", "name": "Spain", "color": "#eab308", "shirt": "#eab308", "wardrobe": "suit", "hair_style": "parted", "pose": "point_up", "hand_prop": "none", "x": 0.70, "y": 0.0, "z": 0.15, "facing": -1, "action": "walk", "emotion": "smirk"},
                ]
            else:
                chars_u = [
                    {"id": "hero", "name": "Hero", "color": col_u, "shirt": col_u, "wardrobe": ward_u, "hair_style": "parted", "pose": pose_u, "hand_prop": "none", "x": 0.50 if bg_u in ("usa_monarchy", "usa_globe", "usa_space", "usa_culture") else (0.34 if bg_u in ("usa_soviet", "usa_domino1776", "usa_shatter", "usa_ww2", "usa_nuke") else 0.66), "y": 0.0, "z": 0.45 if bg_u == "usa_space" else 0.15, "facing": 1 if bg_u in ("usa_soviet", "usa_domino1776", "usa_space", "usa_shatter") else -1, "action": act_u, "emotion": emo_u}
                ]
            scenes_u.append({
                "id": idx_u + 1,
                "start": round(cur_u, 2),
                "end": round(cur_u + du, 2),
                "duration": du,
                "narration": narr,
                "background": bg_u,
                "characters": chars_u,
                "props": [],
                "callout": "",
                "camera": cam_u,
                "slow_mo": False,
                "sfx": sfx_u,
                "sfx_file": SFX_MAP.get(sfx_u, "impactpunch-heavy-000.ogg"),
            })
            cur_u += du
        return {
            "title": "What if USA didnt exist",
            "style": "rick_2d",
            "aspect": aspect,
            "fps": 24,
            "duration": round(cur_u, 2),
            "ai_powered": False,
            "scenes": scenes_u,
        }

    ai_scenes: list[dict[str, Any]] | None = None
    if not script.strip():
        if script_engine == "ollama" or use_ollama:
            ai_scenes = _try_ollama(prompt, style, target_seconds)
        elif script_engine == "opencode" or use_opencode:
            ai_scenes = _try_opencode(prompt, style, target_seconds)
        elif script_engine == "ai_free":
            ai_scenes = (
                _try_cloud_api_director(prompt, style, target_seconds, byok_keys)
                or _try_free_pollinations(prompt, style, target_seconds)
                or _try_opencode(prompt, style, target_seconds)
                or _try_ollama(prompt, style, target_seconds, fast_only=True)
            )

    if ai_scenes:
        raw_items = ai_scenes
    else:
        lines = split_script_lines(script) if script.strip() else _offline_fallback_lines(prompt, style, target_seconds)
        raw_items = [{"narration": ln} for ln in lines]

    scenes: list[dict[str, Any]] = []
    seen_doc_queries: set[str] = set()
    prev_bg = "studio_blue" if style == "zach_3d" else "street"
    cursor = 0.0
    topic_low = f"{prompt} {script}".lower()
    is_crime_topic = bool(re.search(r"\b(atm|bank|steal|stole|prison|jail|police|arrest|glitch|fraud|money|million|cash|server|hack)\b", topic_low))
    is_tech_topic = bool(re.search(r"\b(ai|artificial intelligence|neural|algorithm|internet|computer|server|coding|software|data)\b", topic_low))
    if re.search(r"\b(sound|noise|cancel\w*|headphone\w*|acoustic\w*|wi-?fi|radio|signal|wave|frequency|science|physics|battery|onion|chemical|sky blue|rainbow|prism|ai|algorithm)\b", topic_low):
        everyday_cycle = ["wave_physics", "modern_lounge", "lab", "tv", "street"]
    elif re.search(r"\b(airplane|flight|jet|aviation|pilot|altitude|cabin)\b", topic_low):
        everyday_cycle = ["airplane", "airport", "mountain", "lab", "tv"]
    elif re.search(r"\b(mughals?|babur|panipat|1526|empire|dynasty|kingdom|invad\w*|history|ancient|colonial)\b", topic_low):
        everyday_cycle = ["history_map", "heritage_monument", "street", "ocean", "skyline_office", "tv"]
    else:
        everyday_cycle = ["street", "modern_lounge", "skyline_office", "bakery_shop", "mirror_room", "tv"]

    for idx, item in enumerate(raw_items):
        line = str(item.get("narration") or "").strip()
        line = re.sub(r"(?<=[.!?])\s+\d{1,3}\s*$", "", line).strip()
        if not line:
            continue
        word_cnt = max(3, len(line.split()))
        dur = round(max(1.8, word_cnt / 3.0), 2) if style == "rick_2d" else round(max(2.2, min(7.2, word_cnt / 2.5 + 0.5)), 2)

        raw_bg = item.get("background") if item.get("background") in VALID_BACKGROUNDS else None
        if raw_bg in ("atm_insert", "jail", "jail_corridor", "police", "vault") and not is_crime_topic and not re.search(r"\b(atm|bank|prison|jail|police|arrest)\b", line, re.I):
            raw_bg = None
        if raw_bg in ("server_room", "monitor_click") and not (is_crime_topic or is_tech_topic) and not re.search(r"\b(server|hack|monitor|freeze)\b", line, re.I):
            raw_bg = None
        bg = raw_bg or _detect_bg(line, style, prev_bg)
        if not raw_bg and len(scenes) >= 2 and scenes[-1]["background"] == bg and scenes[-2]["background"] == bg and style == "rick_2d":
            bg = everyday_cycle[idx % len(everyday_cycle)]
        prev_bg = bg

        det_act, det_emo, det_cam, sfx_key = _detect_action_and_emotion(line)
        action = item.get("action") if item.get("action") in VALID_ACTIONS else det_act
        emotion = item.get("emotion") if item.get("emotion") in VALID_EMOTIONS else det_emo
        camera = item.get("camera") if item.get("camera") in VALID_CAMERAS else det_cam
        if idx > 0 and camera in ("wide", "medium") and scenes and scenes[-1]["camera"] == camera:
            camera = ["push", "low_angle", "pan_right", "pull", "orbit", "over_shoulder"][idx % 6]
        if (bg in ("wave_physics", "eye_optics", "mirror_room", "eye_macro", "lab", "space", "history_map", "heritage_monument") and camera in ("zoom_in", "close_up", "closeup", "tight", "bust")) or (bg in ("history_map", "heritage_monument") and camera in ("low_angle", "atm_close")):
            camera = ["orbit", "pull", "pan_right", "wide"][idx % 4]
            if scenes and scenes[-1]["camera"] == camera:
                camera = ["pull", "orbit", "medium", "pan_right"][(idx + 1) % 4]

        raw_props = item.get("props") if isinstance(item.get("props"), list) and item["props"] else _detect_props(line)
        props = [str(p) for p in raw_props[:3] if str(p).strip()]

        two_chars = bool(item.get("two_chars")) if "two_chars" in item else bool(
            re.search(r"\b(they (?:walk|stare|scream|laugh|run|point|gasp|watch|crowd)|boss|he and|strangers|customers|barista|cashier|executives|coworkers|crowds|scientists|everyone|friend|someone|investigator|expert|cellmate|officers|guards)\b", line, re.I)
        )
        if two_chars and camera in ("close_up", "closeup", "zoom_in"):
            camera = "push"

        is_jail_line = bool(re.search(r"\b(prison|jail|cell|bars|inmate|locked|cellmate)\b", line, re.I)) or bg in ("jail", "jail_corridor")
        is_guard_line = bool(re.search(r"\b(guard|police|officer|warden|cop)\b", line, re.I))
        hand_prop = str(item.get("hand_prop") or (props[0] if props else ("card" if bg == "atm_insert" else "none")))
        if hand_prop == "cash_stack":
            hand_prop = "cash"
        low_ln = line.lower()
        raw_pose = str(item.get("pose") or "").strip()
        if raw_pose and raw_pose in VALID_POSES:
            pose = raw_pose
        elif bg == "jail":
            pose = "angry_fists" if emotion == "angry" else "bunk_slump"
        elif bg == "airplane":
            pose = "toast_tip" if "tip" in low_ln or "champagne" in low_ln else "laugh_wave"
        elif bg == "tv":
            pose = "brag_talk"
        elif bg == "office" and is_guard_line and "sleep" not in low_ln:
            pose = "point_tv"
        elif bg == "office" or bg in ("skyline_office", "bright_office", "diner_gray"):
            pose = "sleep" if "sleep" in low_ln else "seated"
            if action in ("run", "walk"):
                action = "talk"
            if emotion == "angry" and not re.search(r"\b(furious|yell\w*|scream\w*|enraged|angry)\b", low_ln):
                emotion = "serious"
        elif bg == "atm_insert" or ("insert" in low_ln and "card" in low_ln):
            pose = "card_insert"
        elif bg == "house":
            pose = "toss_cash" if any(k in low_ln for k in ("buried", "loop", "months", "cash")) else "magic_pull"
        elif bg == "city_night" and any(k in low_ln for k in ("tap", "poured", "dispens")):
            pose = "atm_tap"
        elif bg == "city_night" and any(k in low_ln for k in ("alarm", "why")):
            pose = "point_up"
        elif bg == "city_night" and any(k in low_ln for k in ("coupe", "stuff", "zipper", "duffel")):
            pose = "stuff_bag"
        elif bg == "police" or any(k in low_ln for k in ("siren", "arrest", "surrender")):
            pose = "arms_up"
        elif bg == "city_night" and "card" in low_ln:
            pose = "atm_reach"
        elif hand_prop == "phone" or re.search(r"\b(?:smart)?phones?\b|\bcellphone\b", low_ln):
            pose = "hold_phone"
        elif re.search(r"\b(?:slam\w*|bumped?\s+into|crash(?:ed)?\s+into|walk\w*\s+into\s+.*pole)\b", low_ln):
            pose = "stumble_bump"
        elif any(k in low_ln for k in ("grope", "feel around", "pitch black")):
            pose = "grope_blind"
        elif any(k in low_ln for k in ("snap", "snaps", "mirror", "reflection")):
            pose = "snap_vanish"
        elif any(k in low_ln for k in ("sneak", "tiptoe", "float", "bakery", "heist")):
            pose = "sneak_tiptoe"
        elif hand_prop in ("coffee", "mug", "laptop", "trophy"):
            pose = "hold_prop"
        elif "flashlight" in low_ln or "torch" in low_ln or hand_prop == "flashlight":
            pose = "shine_light"
        elif "switch" in low_ln or "flick" in low_ln:
            pose = "flick_switch"
        elif "lego" in low_ln or "step right over" in low_ln:
            pose = "step_over"
        elif any(k in low_ln for k in ("sunlight", "flashbang", "blind", "glare")):
            pose = "cover_eyes"
        elif hand_prop == "trash_bag" or "trash" in low_ln:
            pose = "hold_bag"
        elif any(k in low_ln for k in ("why", "secret", "catch", "actually", "turns out", "rule")):
            pose = "point_up"
        elif emotion == "angry":
            pose = "angry_fists"
        elif action == "panic" or (emotion == "shocked" and not two_chars):
            pose = "arms_up"
        elif action == "point":
            pose = "point_up"
        elif action == "cheer":
            pose = "laugh_wave"
        elif two_chars and idx % 2 == 0:
            pose = "brag_talk"
        elif emotion in ("smirk", "happy", "laughing"):
            pose = "brag_talk" if idx % 2 == 0 else "point_up"
        elif style == "rick_2d" and action in ("talk", "idle", "sit"):
            pose = ("ask_question", "point_up", "brag_talk")[idx % 3]
        else:
            pose = ""
        hero_wardrobe = str(item.get("wardrobe") or "")
        # Pick deterministic topic-unique character styling so every video has its own distinct cast!
        _seed_key = f"{prompt}|{script[:60]}".lower()
        _h = sum(ord(ch) * (i + 1) for i, ch in enumerate(_seed_key))
        _cast_palettes = [
            ("#0d9488", "hoodie", "parted", "#f59e0b", "fro"),      # teal explorer + amber co-star
            ("#dc2626", "suit", "parted", "#2563eb", "none"),       # crimson exec + blue co-star
            ("#166534", "suit", "fro", "#d97706", "parted"),        # emerald strategist + gold co-star
            ("#7c3aed", "hoodie", "none", "#ec4899", "parted"),     # violet creator + rose co-star
            ("#0284c7", "hoodie", "parted", "#dc2626", "fro"),      # sky engineer + red co-star
            ("#b45309", "bartender", "parted", "#334155", "none"),  # amber host + slate co-star
            ("#be123c", "hoodie", "fro", "#0ea5e9", "parted"),      # rose scientist + cyan co-star
        ]
        _topic_low = f"{prompt} {line}".lower()
        if re.search(r"\b(ocean|underwater|sea|submarine|shark|water|gills)\b", _topic_low):
            _pal = _cast_palettes[0]
        elif re.search(r"\b(bitcoin|crypto|finance|bank|money|market|stock|ledger)\b", _topic_low):
            _pal = _cast_palettes[2]
        elif re.search(r"\b(ai|robot|software|internet|server|space|mars|galaxy|quantum)\b", _topic_low):
            _pal = _cast_palettes[3]
        elif re.search(r"\b(history|empire|king|war|ancient|mughal|rome|dynasty)\b", _topic_low):
            _pal = _cast_palettes[1]
        else:
            _pal = _cast_palettes[_h % len(_cast_palettes)]
        _hero_col, _hero_ward, _hero_hair_def, _co_col, _co_hair_def = _pal

        if hero_wardrobe not in ("jail", "guard", "suit", "hoodie", "bartender"):
            hero_wardrobe = "jail" if is_jail_line else ("guard" if is_guard_line and bg == "office" else ("suit" if bg in ("office", "airplane", "tv") else _hero_ward))
        hero_hair = str(item.get("hair_style") or _hero_hair_def)
        hero_shirt = "#f59e0b" if is_jail_line else (str(item.get("color") or "").strip() if str(item.get("color") or "").startswith("#") else _hero_col)
        invis_val = item.get("invisible")
        if invis_val is True:
            invis_val = "ghost"
        elif invis_val not in (False, None, "fade", "ghost", "hollow_clothes"):
            invis_val = None
        if invis_val is None:
            if re.search(r"\b(clothes stay solid|empty.*hoodie|headless|hollow clothes)\b", low_ln):
                invis_val = "hollow_clothes"
            elif not re.search(r"\b(visible again|staying visible|turn back|average visible|sounds ten times better)\b", low_ln) and re.search(r"\b(turn\w*\s+invisib|becom\w*\s+invisib|invisibility|vanish|transparent\s+(?:eye|retina|body|skin))\b", f"{prompt} {script}", re.I):
                if re.search(r"\b(snap|vanish|turn invisible|disappear|turns invisible)\b", low_ln):
                    invis_val = "fade"
                elif re.search(r"\b(invisible|unnoticed|ghost|sneak|float|blind|raindrop|footprint|thermal|pole)\b", low_ln):
                    invis_val = "ghost"
        hero_char = {
                "id": "hero",
                "name": "Hero",
                "color": hero_shirt,
                "shirt": hero_shirt,
                "wardrobe": hero_wardrobe,
                "hair_style": hero_hair,
                "pose": pose,
                "hand_prop": hand_prop,
                "shades": bool(item.get("shades")) or (bg == "airplane" and bool(re.search(r"\b(champagne|tip|million|rich|vip|party)\b", low_ln))) or (bg == "bright_office" and bool(re.search(r"\b(night|dark|blind|glare|flashbang|light|sun)\b", f"{prompt} {line}", re.I))) or bool(is_guard_line and bg == "office"),
                "headphones": bool(item.get("headphones")) or bool(re.search(r"\b(headphone\w*|earbud\w*|earcup\w*|noise[- ]?cancel\w*)\b", f"{prompt} {line}", re.I)),
                "gold_chain": (bg == "airplane" and bool(re.search(r"\b(champagne|tip|million|rich|vip|party)\b", low_ln))),
                "eye_glow": bool(item.get("eye_glow")),
                "x": 0.44 if bg == "jail" else (0.39 if two_chars else 0.50),
                "y": 0.45 if bg == "jail" else (0.16 if pose == "sleep" else (0.14 if bg in ("airplane", "diner_gray") else 0.0)),
                "z": -0.62 if bg == "jail" else (-0.10 if bg in ("tv", "office", "skyline_office", "diner_gray") else 0.15),
                "facing": 1,
                "action": "jail" if is_jail_line else action,
                "emotion": "happy" if ("smile" in line.lower() or "won" in line.lower()) else emotion,
        }
        if invis_val:
            hero_char["invisible"] = invis_val
        chars = [hero_char]
        if two_chars:
            is_cellmate = is_jail_line and ("cellmate" in line.lower() or "noodle" in line.lower() or "bunk" in line.lower() or "laugh" in line.lower())
            is_villain = bool(re.search(r"\b(boss|greedy|executive|villain|investigator)\b", line, re.I))
            sec_pose = (
                ("laugh_point_down" if emotion == "laughing" else "eat_noodles") if is_cellmate
                else ("arms_up" if bg == "bakery_shop" else ("donut_bite" if is_guard_line and bg == "office" else ("arrest_point" if bg == "police" else ("notepad_shock" if bg == "tv" else ("seated" if bg == "airplane" else "")))))
            )
            chars.append({
                "id": "cellmate" if is_cellmate else ("guard" if is_guard_line else "other"),
                "name": "Cellmate" if is_cellmate else ("Guard" if is_guard_line else ("Boss" if is_villain else "Friend")),
                "color": "#f59e0b" if is_cellmate else ("#94a3b8" if is_guard_line else ("#991B1B" if is_villain else _co_col)),
                "shirt": "#f59e0b" if is_cellmate else ("#94a3b8" if is_guard_line else ("#991B1B" if is_villain else _co_col)),
                "wardrobe": "jail" if is_cellmate else ("guard" if is_guard_line else "suit"),
                "hair_style": "fro" if is_cellmate else _co_hair_def,
                "hair": "fro" if is_cellmate else _co_hair_def,
                "mustache": is_villain or is_guard_line,
                "shades": is_guard_line,
                "pose": sec_pose,
                "hand_prop": "ramen" if is_cellmate else ("donut" if is_guard_line and bg == "office" else ("cuffs" if bg == "police" else ("clipboard" if is_guard_line or bg == "tv" else "none"))),
                "x": 0.36 if is_cellmate else 0.61,
                "y": 2.08 if is_cellmate else (0.14 if bg in ("airplane", "diner_gray") else 0.0),
                "z": -0.62 if is_cellmate else (-0.10 if bg in ("tv", "office", "diner_gray") else (0.85 if is_guard_line else -0.35)),
                "facing": -1,
                "action": "point" if emotion == "laughing" else ("panic" if emotion == "shocked" else "idle"),
                "emotion": emotion if is_villain or emotion in ("laughing", "shocked", "angry") else "neutral",
            })

        slow_mo = (camera == "slow_mo") or ((style == "zach_3d") and bool(re.search(r"\b(slow|impact|bullet|ripple|absorb|shockwave|pressure)\b", line, re.I)))
        if slow_mo:
            camera = "slow_mo"
            if "red_ripple" not in props:
                props.append("red_ripple")

        raw_callout = str(item.get("callout") or "").strip()[:26]
        if not raw_callout and style != "rick_2d":
            line_no_fact = re.sub(r"^\s*(?:fact|number|reason|rule|step|myth|tip)\s*#?\d+\s*[:.)\-–—]\s*", "", line, flags=re.I)
            m_num = re.search(r"(\$[\d,\.]+[MKmk]?|\d+(?:[.,]\d+)?\s*(?:%|×|x\b|m/s²?|mph|km/h|km\b|°[CF]|min(?:utes?)?\b|db|million(?:\s+km)?|billion))", line_no_fact, re.I)
            if m_num:
                raw_callout = m_num.group(1).upper()[:24]
            elif re.search(r"\b(zero point zero|gravity flips to zero)\b", low_ln):
                raw_callout = "0.0 m/s²"
        callout = "" if (style in ("rick_2d", "realistic_doc") and not raw_callout) else raw_callout
        grade = str(item.get("grade") or "").strip()
        if grade not in VALID_GRADES:
            grade = ""

        default_tags = ["LIVE BRIEF", "THE SETUP", "DEEP DIVE", "KEY PROOF", "THE TWIST", "REAL IMPACT", "SCALE CHECK", "FINAL TAKE"]
        sec_tag = str(item.get("section_tag") or "").strip().upper()[:18]
        if not sec_tag:
            if idx == 0:
                sec_tag = "THE HOOK"
            elif idx == len(raw_items) - 1:
                sec_tag = "FINAL TAKE"
            elif re.search(r"\b\d+(?:[.,]\d+)?\s*(?:%|×|°[CF]|km|mph|million|billion)\b", line, re.I):
                sec_tag = "KEY METRIC"
            else:
                sec_tag = default_tags[(idx % (len(default_tags) - 2)) + 1]

        scene_obj = {
            "id": idx + 1,
            "start": round(cursor, 2),
            "end": round(cursor + dur, 2),
            "duration": dur,
            "narration": line,
            "background": bg,
            "characters": chars,
            "props": props,
            "callout": callout,
            "section_tag": sec_tag,
            "camera": camera,
            "slow_mo": slow_mo,
            "sfx": sfx_key,
            "sfx_file": SFX_MAP.get(sfx_key, "metalclick.ogg"),
        }
        if style in ("realistic_doc", "kinetic"):
            q_str, ai_p, motion = _build_scene_image_query(line, idx, topic_low)
            raw_q = str(item.get("image_query") or q_str)
            parts = [p.strip() for p in raw_q.split("|") if p.strip()]
            primary_key = (parts[0] if parts else raw_q).lower()
            if primary_key in seen_doc_queries:
                # Rotate pipe alternatives first, then pull a fresh topic-specific pool entry
                rotated = [p for p in parts if p.lower() not in seen_doc_queries]
                if rotated:
                    parts = rotated + [p for p in parts if p not in rotated]
                else:
                    if re.search(r"\b(vikings?|norse|vinland|leif erikson|longship)\b", topic_low):
                        alt_pool = ["Viking ship", "Oseberg ship", "L'Anse aux Meadows", "Norwegian fjord", "Runestone", "Borg Viking Museum", "Viking Age"]
                    elif re.search(r"\b(roman|rome|caesar|augustus|colosseum)\b", topic_low):
                        alt_pool = ["Colosseum", "Roman Forum", "Pantheon Rome", "Pont du Gard", "Appian Way", "Hagia Sophia", "Arch of Constantine"]
                    elif re.search(r"\b(japan|samurai|kyoto|shogun|tokyo)\b", topic_low):
                        alt_pool = ["Mount Fuji Kawaguchiko", "Samurai armor", "Fushimi Inari-taisha", "Himeji Castle", "Tokyo skyline night", "Kinkaku-ji Kyoto"]
                    else:
                        alt_pool = ["Historical world map", "Ancient manuscript", "Maritime sailing ship", "Historic stone fortress", "Earth from space NASA", "Sunset skyline aerial"]
                    fresh = [a for a in alt_pool if a.lower() not in seen_doc_queries]
                    if fresh:
                        parts = [fresh[idx % len(fresh)], *parts]
                raw_q = "|".join(parts)
            if parts:
                seen_doc_queries.add(parts[0].lower())
            scene_obj["image_query"] = raw_q
            scene_obj["ai_prompt"] = str(item.get("ai_prompt") or ai_p)
            scene_obj["motion"] = str(item.get("motion") or motion)
        if grade:
            scene_obj["grade"] = grade
        scenes.append(scene_obj)
        cursor += dur

    return {
        "title": re.sub(r"\binvavded\b", "invaded", (prompt or (scenes[0]["narration"] if scenes else "Animation")), flags=re.I)[:60],
        "style": style,
        "aspect": aspect,
        "fps": 24,
        "duration": round(cursor, 2),
        "ai_powered": bool(ai_scenes),
        "auto_reason": auto_reason,
        "scenes": scenes,
    }
