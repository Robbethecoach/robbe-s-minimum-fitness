-- Library cards filled in by Claude (22 Dec 2026) for Robbe to check. Only empty fields are filled; every card stays on To review.
-- New machine cards: slug|name|role|region|category|unit|sets|reps|cue 1|cue 2|cue 3|overload note
INSERT INTO public.exercise_library (slug,name,role,quality,region,category,equipment,unit,default_sets,default_reps,cues,overload_by,overload_note,superset_ok,needs_review,review_note)
SELECT p[1],p[2],p[3],'strength',p[4],p[5],'machine',p[6],p[7]::smallint,p[8],p[9:11],'{reps,weight}',p[12],p[3]='extra',true,'New machine version, no video yet. Remove it from an exercise if you do not want it.'
FROM (SELECT string_to_array(line,'|') p FROM regexp_split_to_table($m$hack-squat-machine|Hack squat machine|accessory|lower|Squat|reps|3|8–12|Back and hips flat on the pad|Feet shoulder-width, push through the whole foot|Slow down, as deep as your back stays flat|All sets at the top of the rep range? Add 5 kg. Keep the same depth.
smith-machine-romanian-deadlift|Smith machine Romanian deadlift|accessory|lower|Hinge|reps|3|8–12|Soft knees, push your hips back|Bar slides along your legs|Stop at a hamstring stretch, back stays flat|All sets at the top of the rep range? Add 2.5 kg.
chest-press-machine|Chest press machine|accessory|upper|Upper push|reps|3|8–12|Handles at mid-chest height|Shoulder blades back and down on the pad|Press out, then a slow return to a stretch|All sets at the top of the rep range? One plate up.
incline-chest-press-machine|Incline chest press machine|accessory|upper|Upper push|reps|3|8–12|Handles at upper-chest height|Shoulder blades back and down on the pad|Press up, then a slow return to a stretch|All sets at the top of the rep range? One plate up.
shoulder-press-machine|Shoulder press machine|accessory|upper|Upper push|reps|3|8–12|Handles at shoulder height, back on the pad|Ribs down, press up without shrugging|Lower slowly to ear level|All sets at the top of the rep range? One plate up.
hip-thrust-machine|Hip thrust machine|accessory|lower|Hinge|reps|3|8–12|Belt or pad across your hips|Shins vertical at the top|Full lockout, ribs down, squeeze your glutes|All sets at the top of the rep range? Add 5 kg.
single-leg-curl-machine|Single leg curl machine|accessory|lower|Hinge|per_side|3|8–10|Knee in line with the pivot of the machine|Hips stay down on the pad|Curl fully, return in 3 s|Both legs at the top of the rep range? One plate up.
calf-raise-machine|Calf raise machine|accessory|lower|Single leg|reps|3|12–15|Balls of your feet on the edge|Deep stretch at the bottom|Pause at the top, lower slowly|All sets at the top of the rep range? One plate up.
reverse-fly-machine|Reverse fly machine|accessory|upper|Upper pull|reps|2|12–15|Chest on the pad, handles at shoulder height|Open wide with long arms|Slow return, shoulders stay down|All sets at the top of the rep range? One plate up.
biceps-curl-machine|Biceps curl machine|extra|upper|Arms & shoulders|reps|2|10–12|Elbows in line with the pivot of the machine|Upper arms stay on the pad|Curl fully, lower in 2-3 s|All sets at the top of the rep range? One plate up.
triceps-extension-machine|Triceps extension machine|extra|upper|Arms & shoulders|reps|2|10–12|Elbows in line with the pivot of the machine|Shoulders stay down|Straighten fully, slow return to a stretch|All sets at the top of the rep range? One plate up.
lateral-raise-machine|Lateral raise machine|extra|upper|Arms & shoulders|reps|2|10–12|Shoulders in line with the pivot of the machine|Lead with the elbows, no shrugging|Up to shoulder height, lower slowly|All sets at the top of the rep range? One plate up.$m$, E'\n') line) x
ON CONFLICT (slug) DO NOTHING;

-- Existing cards: slug|overload order|note|easier|harder|machine   (^ = All sets at the top of the rep range?)
WITH fill AS (
  SELECT p[1] slug, string_to_array(p[2],',') obby, nullif(replace(p[3],'^','All sets at the top of the rep range?'),'') onote, nullif(p[4],'') reg, nullif(p[5],'') prog, nullif(p[6],'') mach
  FROM (SELECT string_to_array(line,'|') p FROM regexp_split_to_table($f$back-squat|reps,weight|^ Add 2.5 kg. Same depth every rep.||pause-squat|hack-squat-machine
front-squat|reps,weight|^ Add 2.5 kg. Stay put if your elbows start to drop.|||hack-squat-machine
pause-squat|reps,weight|^ Add 2.5 kg. The pause stays the same length.|back-squat||hack-squat-machine
tempo-squat|reps,weight|^ Add 2.5 kg. Keep the slow way down.|goblet-squat|pause-squat|hack-squat-machine
zercher-squat|reps,weight|^ Add 2.5 kg. Stay put if your upper back rounds.|goblet-squat|front-squat|hack-squat-machine
conventional-deadlift|reps,weight|^ Add 2.5 to 5 kg. Only if your back stays flat.|||smith-machine-romanian-deadlift
trap-bar-deadlift|reps,weight|^ Add 2.5 to 5 kg.|||smith-machine-romanian-deadlift
romanian-deadlift|reps,weight|^ Add 2.5 kg. Same hamstring stretch every rep.|dowel-hip-hinge-drill|trap-bar-deadlift|smith-machine-romanian-deadlift
barbell-bench-press|reps,weight|^ Add 1 to 2.5 kg.|||chest-press-machine
paused-bench-press|reps,weight|^ Add 1 to 2.5 kg. The pause stays the same length.|barbell-bench-press||chest-press-machine
incline-bench-press|reps,weight|^ Add 1 to 2.5 kg.|incline-dumbbell-bench-press||incline-chest-press-machine
overhead-press|reps,weight|^ Add 1 kg. Small jumps work best here.|||shoulder-press-machine
pull-up|reps,weight|^ Hang 1 to 2.5 kg from a belt.|||lat-pulldown-cable
weighted-chin-up|reps,weight|^ Add 1 to 2.5 kg. Always from a full hang.|pull-up||lat-pulldown-cable
chest-supported-barbell-row|reps,weight|^ Add 1 to 2.5 kg. Your chest stays on the bench.|||cable-row
box-squat|reps,weight|^ Add 2.5 kg.|goblet-squat|back-squat|leg-press
goblet-squat|reps,range,weight|All sets at the top of the rep range and full depth? Take a heavier weight.||front-squat|leg-press
leg-press|reps,weight|^ Add 5 kg. Keep the same depth.||single-leg-press|
single-leg-press|reps,weight|Both legs at the top of the rep range? Add 2.5 to 5 kg.|leg-press|bulgarian-split-squat|
split-squat-ondersteund|range,reps|Knee lightly to the floor on every rep, then hold on less and less.||split-squat|single-leg-press
split-squat|range,reps,weight|Back knee close to the floor first. Top of the rep range on both legs? Hold heavier dumbbells.|||single-leg-press
bulgarian-split-squat|reps,weight|Both legs at the top of the rep range? Take the next dumbbells.|||single-leg-press
front-foot-elevated-bulgarian-split-squat|range,reps,weight|Use the full extra depth before you add weight.|bulgarian-split-squat||single-leg-press
reverse-lunge|reps,weight|Both legs at the top of the rep range? Take the next dumbbells.|split-squat|walking-lunges|single-leg-press
walking-lunges|reps,weight|Both legs at the top of the rep range? Take the next dumbbells.|reverse-lunge|bulgarian-split-squat|single-leg-press
step-up|reps,weight|No push from the bottom foot. Then heavier dumbbells, and only after that a higher box.|split-squat-ondersteund|step-down|single-leg-press
step-down|tempo,range,weight|Lower in 3 to 5 s with level hips. Then a higher box, then light dumbbells.|||
crossover-step-down|tempo,range|Lower in 3 to 5 s with level hips, then use a slightly higher box.|step-down||
single-leg-rdl|range,reps,weight|Steady hips first. Both legs at the top of the rep range? Take the next dumbbell.|romanian-deadlift|hamstring-single-leg-goodmorning|single-leg-curl-machine
hamstring-single-leg-goodmorning|range,reps,weight|Hinge a little deeper with a flat back before you add weight.|single-leg-rdl||single-leg-curl-machine
glute-bridge|reps,weight|Top of the rep range with a 1 s squeeze? Add weight on your hips.||hip-thrust|hip-thrust-machine
hip-thrust|reps,weight|All sets at the top of the rep range with a full lockout? Add 2.5 to 5 kg.|glute-bridge||hip-thrust-machine
calf-raise|range,reps,weight|Full stretch and a pause at the top on every rep. Then add weight, or go to one leg.|||calf-raise-machine
hip-abduction-moil||Push harder, not longer. Build up to full effort over the first 2 to 3 s.|||
dumbbell-bench-press|reps,weight|^ Take the next dumbbells.|pushup|barbell-bench-press|chest-press-machine
incline-dumbbell-bench-press|reps,weight|^ Take the next dumbbells.|dumbbell-bench-press|incline-bench-press|incline-chest-press-machine
pushup|range,reps|Chest to the floor on every rep. Past the top of the rep range? Put your feet on a bench.||dumbbell-bench-press|chest-press-machine
incline-pushup|reps,range|^ Put your hands lower.||pushup|chest-press-machine
seated-dumbbell-press|reps,weight|^ Take the next dumbbells.|landmine-press|overhead-press|shoulder-press-machine
landmine-press|reps,weight|Both sides at the top of the rep range? Add 1 to 2.5 kg.||seated-dumbbell-press|
z-press|reps,weight|All sets at the top of the rep range without leaning back? Add 1 to 2.5 kg.|seated-dumbbell-press||shoulder-press-machine
lat-pulldown-cable|reps,weight|^ One plate up on the stack.|||
cable-row|reps,weight|^ One plate up on the stack. No swinging.||one-arm-dumbbell-row|
single-arm-pulldown|reps,weight|Both sides at the top of the rep range? One plate up on the stack.|band-assisted-pulldown|lat-pulldown-cable|
one-arm-dumbbell-row|reps,weight|Both sides at the top of the rep range? Take the next dumbbell.|cable-row|chest-supported-barbell-row|cable-row
ring-row|reps|^ Walk your feet further forward.||chest-supported-barbell-row|cable-row
band-assisted-pull-up|reps|^ Use a lighter band.|||lat-pulldown-cable
band-assisted-pulldown|reps|^ Use a heavier band.||lat-pulldown-cable|lat-pulldown-cable
chin-up-negative|tempo,reps|Build up to 5 s on the way down, then add a rep.|band-assisted-pulldown|band-assisted-pull-up|lat-pulldown-cable
band-pull-aparts|reps,tempo|Then use a heavier band, or hold it with your hands closer together.|||reverse-fly-machine
single-arm-cuban-rotation|reps,weight|Stay light: add 0.5 to 1 kg, and only when your elbow stays still.|||
biceps-curl|reps,weight|All sets at the top of the rep range without swinging? Take the next weight.||zottman-curls|biceps-curl-machine
hammer-curl|reps,weight|^ Take the next dumbbells.|||biceps-curl-machine
zottman-curls|reps,weight|All sets at the top of the rep range with a slow way down? Take the next dumbbells.|biceps-curl||biceps-curl-machine
overhead-tricep-extensions|range,reps,weight|Deep stretch behind your head first. Then add weight.|||triceps-extension-machine
lateral-raise|reps,weight|Jumps are big here: add 2 to 3 reps past the range before you take the next dumbbells.||single-arm-leaning-lateral-raise|lateral-raise-machine
single-arm-leaning-lateral-raise|reps,tempo,weight|Lower in 3 s on every rep before you go heavier.|lateral-raise||lateral-raise-machine
single-arm-leaning-lateral-raise-links|reps,tempo,weight|Lower in 3 s on every rep before you go heavier.|lateral-raise||lateral-raise-machine
plank|time|All sets at the longest time? Reach one arm forward, switching sides.|deadbug||
deadbug|range,reps|Reach longer and lower with your back flat on the floor. Then hold a light weight.||plank|
side-plank-knie-n|time|Both sides at the longest time? Move on to the side plank lift.||side-plank-lift|
side-plank-lift|range,time|Lift higher first, then keep going for longer. After that, hold a weight on your hip.|||
copenhagen-plank-knie|time|Both sides at the longest time? Move on to the full version.|side-plank-knie-n|copenhagen-plank-volledig|
copenhagen-plank-volledig|time|Both sides at the longest time with high hips? Move on to the moving version.|||
copenhagen-plank-moving|range,time|Lower the hips further before you go for longer.|copenhagen-plank-volledig||
t-spine-cable-rotation|range,reps,weight|Turn further with still hips first. Then one plate up on the stack.|thoracic-rotation||
farmer-carry|weight|Walk the full distance on every set without putting the weights down. Then go heavier.||suitcase-carry|
suitcase-carry|weight|Full distance on both sides without leaning? Go heavier.|farmer-carry|overhead-carry|
overhead-carry|weight|Full distance with a locked arm and ribs down? Add 1 to 2 kg.|suitcase-carry||
box-jumps||Jump higher, not more. Take a higher box only when every landing is soft and quiet.|step-down-landing|depth-jump-reactive|
broad-jump||Jump further, not more. A jump only counts if you stick the landing.|box-jumps||
depth-jump-reactive||Rebound faster and higher. Take a higher box only if your ground contact stays short.|box-jumps||
lateral-jump||Jump wider, as long as you stick every landing.|step-down-landing||
pogo-hops||Bounce higher with the same quick contacts. Then add 5 s.||single-leg-hops|
single-leg-hops|reps|Add a hop only while every contact stays quick and quiet.|pogo-hops||
single-leg-landing||Three quiet landings in a row? Drop from a slightly higher box.|step-down-landing|single-leg-leaps|
single-leg-leaps||Leap further, as long as you land still on one leg.|single-leg-landing||
step-down-landing||Every landing quiet and still? Use a slightly higher box.||box-jumps|
push-press|weight|Add 1 to 2.5 kg only while the bar stays fast. Slower than last week? Stay at this weight.|overhead-press||
wallball-slams|weight|Slam harder first. Take a heavier ball only if you stay just as fast.|||
wallball-throws|weight|Throw higher first. Take a heavier ball only if you stay just as fast.|||
abduction-hip-dips|range,reps|Dip a little deeper each week, always under control.|||
active-hero|range,reps|Lean back a little further each week, with your ribs down.|||
butterfly-stretch|range,time|Knees a little lower or chest a little further forward. Never bounce.||straddle-good-morning-bent-legs|
couch-stretch|range,time|Knee closer to the wall, then your torso more upright.|||
dowel-hip-hinge-drill|range,tempo|Hinge deeper without losing a contact point. Clean? Move on to the Romanian deadlift.||romanian-deadlift|
elevated-pigeon-stretch|range,time|Fold a little further over your shin with a long back.|piriformis-stretch||
piriformis-stretch|range,time|Pull your knee a little closer each week.||elevated-pigeon-stretch|
hamstring-pull-push-2ways|range,reps|Go a little deeper into the stretch, and pull and push harder.|||
horse-stance|time,range|Hold the full time first. Then sit lower.||horse-stance-squats|
horse-stance-squats|range,reps,weight|Sit lower first. Then hold a light weight at your chest.|horse-stance||
jefferson-curl|range,weight|Roll down further first. Then add 1 to 2 kg at a time. Stay light and slow.|||
leg-swings|range|Swing a little higher each week. Your standing leg and back stay still.|||
long-lunge-deadlift|range,reps,weight|Hinge deeper with a flat back first. Then hold a heavier weight.|world-s-greatest-stretch||
maximum-overcoming-isometric-lift-compression||Lift harder, not longer. Build up to full effort over the first 2 to 3 s.|straddle-compression||
shoulder-overhead-drill|range,reps|Reach further overhead without your ribs lifting.|||
shoulder-swimmers|range,reps,tempo|Hands higher off the floor first. Then slower. After that, hold 0.5 to 1 kg.|||
side-split-contractions|range|Slide a little wider each week and press just as hard.|sidesplit-hold-for-time||
sidesplit-hold-for-time|time,range|Hold the full time first. Then go a little wider.|butterfly-stretch|side-split-contractions|
sleeper-stretch|range,time|Forearm a little closer to the floor. Stay gentle: this one is never about force.|||
straddle-compression|range,time|Put your hands further forward, or lift your heels higher.||maximum-overcoming-isometric-lift-compression|
straddle-good-morning-bent-legs|range,reps,weight|Hinge deeper with a flat back first. Then hold a light weight.|butterfly-stretch||
thoracic-rotation|range,reps|Turn a little further each week while your hips stay still.||t-spine-cable-rotation|
world-s-greatest-stretch|range,reps|Elbow closer to the floor and a longer reach to the ceiling.||long-lunge-deadlift|$f$, E'\n') line) x
)
UPDATE public.exercise_library l SET
  overload_by = CASE WHEN l.overload_by = '{}' AND l.overload_note IS NULL THEN f.obby ELSE l.overload_by END,
  overload_note = CASE WHEN l.overload_by = '{}' AND l.overload_note IS NULL THEN f.onote ELSE l.overload_note END,
  regression_id = COALESCE(l.regression_id, (SELECT id FROM public.exercise_library x WHERE x.slug = f.reg)),
  progression_id = COALESCE(l.progression_id, (SELECT id FROM public.exercise_library x WHERE x.slug = f.prog)),
  machine_id = COALESCE(l.machine_id, (SELECT id FROM public.exercise_library x WHERE x.slug = f.mach)),
  needs_review = true
FROM fill f WHERE f.slug = l.slug;

-- Missing cues, written from the name: slug|cue 1|cue 2|cue 3|extra note for Robbe
UPDATE public.exercise_library l SET cues = p[2:4], needs_review = true,
  review_note = left(concat_ws(' ', l.review_note, 'Cues written from the name, not the video: check them.', nullif(p[5],'')), 300)
FROM (SELECT string_to_array(line,'|') p FROM regexp_split_to_table($c$abduction-hip-dips|Hips square, standing leg tall|Let one hip drop slowly, then lift it back up|Work from the side of the hip, no swinging|
active-hero|Kneel with your shins down and hips tall|Squeeze your glutes, ribs down|Lean back slowly from the knees, then come back up|
ankle-mobility-test|Toes facing the wall, heel flat|Push your knee to the wall|Move back until the heel lifts, measure toe to wall|
hamstring-mobility-test|Lie on your back, both legs straight|Lift one leg as high as you can, knee straight|The other leg stays flat on the floor|
hip-flexor-test|Lie on the edge of a bench, hug one knee|Let the other leg hang down relaxed|Look: does the thigh reach bench height?|
hip-internal-rotation-test|Sit tall, knees bent at 90 degrees|Turn one foot out, the knee stays still|Do not lift or shift your hips|
shoulder-mobility-test|One hand over your shoulder, one behind your back|Bring your fingers toward each other|Measure the gap, then switch sides|
hamstring-pull-push-2ways|Hamstring on stretch, back flat|Pull the heel down hard, then relax|Push the other way, then go a little deeper|
long-lunge-deadlift|Long stance, front leg almost straight|Push your hips back with a flat back|Stop at the stretch, push the floor away to stand|
maximum-overcoming-isometric-lift-compression|Lift against something that does not move|Build up to full effort, then hold|Keep breathing, do not lean back|45-60 s looks long for a maximum effort: maybe 5-10 s?
shoulder-overhead-drill|Ribs down, low back still|Reach overhead with long arms|Move slowly, stop when your back arches|
straddle-compression|Sit tall, legs wide and straight|Hands on the floor in front of you|Lift your heels by squeezing your hip flexors|
copenhagen-plank-moving|Top foot on the bench, body in one line|Lower your hips slowly toward the floor|Squeeze the inner thigh to lift back up|
crossover-step-down|Stand on the box on one leg|Reach the free leg behind and across, tap the floor|Hips level, knee in line with your toes|
hamstring-single-leg-goodmorning|Stand on one leg, soft knee|Push your hips back, back flat and hips square|Feel the hamstring, then drive your hips forward|
hip-abduction-moil|Push your leg out against something that does not move|Build up to full effort, then hold|Hips and torso stay still, keep breathing|Read MOIL as maximum overcoming isometric lift. 30-45 s looks long for a maximum effort: maybe 5-10 s?$c$, E'\n') line) x
WHERE l.slug = p[1] AND cardinality(l.cues) = 0;

UPDATE public.exercise_library SET review_note = concat_ws(' ', review_note, 'The cues land on two feet, but the card counts per side: reps instead?') WHERE slug = 'step-down-landing';

-- Dutch words in names that members see. The slug still matches the master list.
UPDATE public.exercise_library l SET name = v.new, review_note = concat_ws(' ', l.review_note, 'Name was "' || v.old || '".')
FROM (VALUES ('copenhagen-plank-knie','Copenhagen plank (knie)','Copenhagen plank (knee)'), ('copenhagen-plank-volledig','Copenhagen plank (volledig)','Copenhagen plank (full)'),
  ('side-plank-knie-n','Side plank (knieën)','Side plank (knees)'), ('split-squat-ondersteund','Split squat (ondersteund)','Split squat (supported)'),
  ('single-arm-leaning-lateral-raise-links','Single arm leaning lateral raise (links)','Single arm leaning lateral raise (left)')) v(slug, old, new)
WHERE l.slug = v.slug AND l.name = v.old;
