'use strict';
/* ============================================================
   Reference data: exercises, cardio, sports, strength standards
   ============================================================ */

const EQUIP = {
  bb: 'Barbell', db: 'Dumbbell', machine: 'Machine', cable: 'Cable', bw: 'Bodyweight',
  ez: 'EZ Bar', smith: 'Smith', kb: 'Kettlebell', plate: 'Plate', landmine: 'Landmine', trap: 'Trap Bar',
};

// Six primary hexagon axes + peripheral categories
const GROUPS = ['chest', 'back', 'shoulders', 'legs', 'biceps', 'triceps'];
const PERIPHERAL = ['core', 'glutes', 'calves', 'forearms'];
const GROUP_LABEL = {
  chest: 'Chest', back: 'Back', shoulders: 'Shoulders', legs: 'Legs', biceps: 'Biceps', triceps: 'Triceps',
  core: 'Core', glutes: 'Glutes', calves: 'Calves', forearms: 'Forearms',
};

/* [id, name, group, equipment, std, compound, bwFrac]
   std   = average gym-goer 1RM for the exercise as a multiple of bodyweight (adult male, 20s).
           Dumbbell lifts are per dumbbell. For bodyweight moves, std is total load (body share + added).
   bwFrac = share of bodyweight moved on bodyweight exercises (logged weight = added weight). */
const EX_RAW = [
  // ---- Chest
  ['bench_press', 'Barbell Bench Press', 'chest', 'bb', 1.0, 1],
  ['incline_bench', 'Incline Barbell Bench Press', 'chest', 'bb', 0.85, 1],
  ['decline_bench', 'Decline Barbell Bench Press', 'chest', 'bb', 1.0, 1],
  ['floor_press', 'Barbell Floor Press', 'chest', 'bb', 0.85, 1],
  ['smith_bench', 'Smith Machine Bench Press', 'chest', 'smith', 0.9, 1],
  ['smith_incline', 'Smith Machine Incline Press', 'chest', 'smith', 0.75, 1],
  ['db_bench', 'Dumbbell Bench Press', 'chest', 'db', 0.38, 1],
  ['incline_db_bench', 'Incline Dumbbell Press', 'chest', 'db', 0.32, 1],
  ['decline_db_bench', 'Decline Dumbbell Press', 'chest', 'db', 0.38, 1],
  ['db_fly', 'Dumbbell Fly', 'chest', 'db', 0.16, 0],
  ['incline_db_fly', 'Incline Dumbbell Fly', 'chest', 'db', 0.14, 0],
  ['machine_chest_press', 'Machine Chest Press', 'chest', 'machine', 0.85, 1],
  ['incline_machine_press', 'Incline Machine Press', 'chest', 'machine', 0.7, 1],
  ['pec_deck', 'Pec Deck / Machine Fly', 'chest', 'machine', 0.7, 0],
  ['cable_fly', 'Cable Crossover', 'chest', 'cable', 0.2, 0],
  ['low_cable_fly', 'Low-to-High Cable Fly', 'chest', 'cable', 0.15, 0],
  ['push_up', 'Push-Up', 'chest', 'bw', 0.75, 1, 0.64],
  ['chest_dip', 'Chest Dip', 'chest', 'bw', 1.25, 1, 1.0],
  ['svend_press', 'Svend Press', 'chest', 'plate', 0.12, 0],
  ['landmine_chest_press', 'Landmine Press (Chest)', 'chest', 'landmine', 0.45, 1],

  // ---- Back
  ['deadlift', 'Deadlift', 'back', 'bb', 1.5, 1],
  ['rack_pull', 'Rack Pull', 'back', 'bb', 1.65, 1],
  ['barbell_row', 'Barbell Row', 'back', 'bb', 0.8, 1],
  ['pendlay_row', 'Pendlay Row', 'back', 'bb', 0.75, 1],
  ['seal_row', 'Seal Row', 'back', 'bb', 0.65, 1],
  ['db_row', 'One-Arm Dumbbell Row', 'back', 'db', 0.38, 1],
  ['chest_supported_db_row', 'Chest-Supported Dumbbell Row', 'back', 'db', 0.3, 1],
  ['t_bar_row', 'T-Bar Row', 'back', 'landmine', 0.8, 1],
  ['meadows_row', 'Meadows Row', 'back', 'landmine', 0.35, 1],
  ['seated_cable_row', 'Seated Cable Row', 'back', 'cable', 0.75, 1],
  ['single_arm_cable_row', 'Single-Arm Cable Row', 'back', 'cable', 0.35, 1],
  ['machine_row', 'Machine Row', 'back', 'machine', 0.75, 1],
  ['chest_supported_row', 'Chest-Supported Machine Row', 'back', 'machine', 0.7, 1],
  ['lat_pulldown', 'Lat Pulldown', 'back', 'cable', 0.75, 1],
  ['close_grip_pulldown', 'Close-Grip Lat Pulldown', 'back', 'cable', 0.75, 1],
  ['single_arm_pulldown', 'Single-Arm Lat Pulldown', 'back', 'cable', 0.35, 1],
  ['machine_pulldown', 'Machine Pulldown', 'back', 'machine', 0.8, 1],
  ['straight_arm_pulldown', 'Straight-Arm Pulldown', 'back', 'cable', 0.3, 0],
  ['pull_up', 'Pull-Up', 'back', 'bw', 1.15, 1, 1.0],
  ['chin_up', 'Chin-Up', 'back', 'bw', 1.2, 1, 1.0],
  ['assisted_pull_up', 'Assisted Pull-Up (log assist as negative)', 'back', 'bw', 1.15, 1, 1.0],
  ['inverted_row', 'Inverted Row', 'back', 'bw', 0.75, 1, 0.6],
  ['back_extension', 'Back Extension', 'back', 'bw', 0.75, 0, 0.5],
  ['good_morning', 'Good Morning', 'back', 'bb', 0.6, 1],
  ['bb_shrug', 'Barbell Shrug', 'back', 'bb', 1.3, 0],
  ['db_shrug', 'Dumbbell Shrug', 'back', 'db', 0.5, 0],
  ['pullover', 'Dumbbell Pullover', 'back', 'db', 0.3, 0],

  // ---- Shoulders
  ['ohp', 'Overhead Press', 'shoulders', 'bb', 0.65, 1],
  ['push_press', 'Push Press', 'shoulders', 'bb', 0.8, 1],
  ['seated_bb_press', 'Seated Barbell Press', 'shoulders', 'bb', 0.6, 1],
  ['z_press', 'Z Press', 'shoulders', 'bb', 0.55, 1],
  ['smith_ohp', 'Smith Machine Shoulder Press', 'shoulders', 'smith', 0.6, 1],
  ['db_shoulder_press', 'Dumbbell Shoulder Press', 'shoulders', 'db', 0.28, 1],
  ['arnold_press', 'Arnold Press', 'shoulders', 'db', 0.24, 1],
  ['machine_shoulder_press', 'Machine Shoulder Press', 'shoulders', 'machine', 0.6, 1],
  ['landmine_press', 'Landmine Press', 'shoulders', 'landmine', 0.4, 1],
  ['lateral_raise', 'Dumbbell Lateral Raise', 'shoulders', 'db', 0.12, 0],
  ['cable_lateral', 'Cable Lateral Raise', 'shoulders', 'cable', 0.08, 0],
  ['machine_lateral', 'Machine Lateral Raise', 'shoulders', 'machine', 0.35, 0],
  ['front_raise', 'Front Raise', 'shoulders', 'db', 0.13, 0],
  ['upright_row', 'Upright Row', 'shoulders', 'bb', 0.45, 1],
  ['face_pull', 'Face Pull', 'shoulders', 'cable', 0.35, 0],
  ['reverse_fly', 'Rear Delt Fly (Dumbbell)', 'shoulders', 'db', 0.12, 0],
  ['rear_delt_machine', 'Reverse Pec Deck', 'shoulders', 'machine', 0.4, 0],
  ['handstand_push_up', 'Handstand Push-Up', 'shoulders', 'bw', 0.9, 1, 0.9],

  // ---- Legs
  ['squat', 'Back Squat', 'legs', 'bb', 1.25, 1],
  ['front_squat', 'Front Squat', 'legs', 'bb', 1.0, 1],
  ['box_squat', 'Box Squat', 'legs', 'bb', 1.15, 1],
  ['pause_squat', 'Pause Squat', 'legs', 'bb', 1.05, 1],
  ['smith_squat', 'Smith Machine Squat', 'legs', 'smith', 1.1, 1],
  ['hack_squat', 'Hack Squat', 'legs', 'machine', 1.5, 1],
  ['pendulum_squat', 'Pendulum Squat', 'legs', 'machine', 1.2, 1],
  ['belt_squat', 'Belt Squat', 'legs', 'machine', 1.2, 1],
  ['leg_press', 'Leg Press', 'legs', 'machine', 2.5, 1],
  ['single_leg_press', 'Single-Leg Press', 'legs', 'machine', 1.1, 1],
  ['goblet_squat', 'Goblet Squat', 'legs', 'db', 0.45, 1],
  ['bulgarian_split_squat', 'Bulgarian Split Squat', 'legs', 'db', 0.3, 1],
  ['walking_lunge', 'Walking Lunge (Dumbbell)', 'legs', 'db', 0.3, 1],
  ['reverse_lunge', 'Reverse Lunge (Dumbbell)', 'legs', 'db', 0.3, 1],
  ['barbell_lunge', 'Barbell Lunge', 'legs', 'bb', 0.7, 1],
  ['step_up', 'Dumbbell Step-Up', 'legs', 'db', 0.3, 1],
  ['rdl', 'Romanian Deadlift', 'legs', 'bb', 1.1, 1],
  ['db_rdl', 'Dumbbell Romanian Deadlift', 'legs', 'db', 0.4, 1],
  ['single_leg_rdl', 'Single-Leg RDL', 'legs', 'db', 0.25, 1],
  ['sumo_deadlift', 'Sumo Deadlift', 'legs', 'bb', 1.5, 1],
  ['trap_bar_deadlift', 'Trap Bar Deadlift', 'legs', 'trap', 1.6, 1],
  ['power_clean', 'Power Clean', 'legs', 'bb', 0.85, 1],
  ['leg_extension', 'Leg Extension', 'legs', 'machine', 0.9, 0],
  ['lying_leg_curl', 'Lying Leg Curl', 'legs', 'machine', 0.6, 0],
  ['seated_leg_curl', 'Seated Leg Curl', 'legs', 'machine', 0.65, 0],
  ['nordic_curl', 'Nordic Hamstring Curl', 'legs', 'bw', 0.6, 0, 0.6],
  ['adductor_machine', 'Hip Adduction Machine', 'legs', 'machine', 0.9, 0],
  ['sissy_squat', 'Sissy Squat', 'legs', 'bw', 0.6, 0, 0.6],

  // ---- Biceps
  ['barbell_curl', 'Barbell Curl', 'biceps', 'bb', 0.4, 0],
  ['ez_curl', 'EZ Bar Curl', 'biceps', 'ez', 0.38, 0],
  ['db_curl', 'Dumbbell Curl', 'biceps', 'db', 0.17, 0],
  ['hammer_curl', 'Hammer Curl', 'biceps', 'db', 0.2, 0],
  ['incline_db_curl', 'Incline Dumbbell Curl', 'biceps', 'db', 0.14, 0],
  ['preacher_curl', 'Preacher Curl (EZ)', 'biceps', 'ez', 0.33, 0],
  ['machine_preacher', 'Machine Preacher Curl', 'biceps', 'machine', 0.35, 0],
  ['cable_curl', 'Cable Curl', 'biceps', 'cable', 0.35, 0],
  ['bayesian_curl', 'Bayesian Cable Curl', 'biceps', 'cable', 0.15, 0],
  ['concentration_curl', 'Concentration Curl', 'biceps', 'db', 0.15, 0],
  ['spider_curl', 'Spider Curl', 'biceps', 'db', 0.14, 0],
  ['drag_curl', 'Drag Curl', 'biceps', 'bb', 0.32, 0],
  ['rope_hammer_curl', 'Rope Hammer Curl', 'biceps', 'cable', 0.35, 0],

  // ---- Triceps
  ['close_grip_bench', 'Close-Grip Bench Press', 'triceps', 'bb', 0.85, 1],
  ['jm_press', 'JM Press', 'triceps', 'bb', 0.6, 1],
  ['skull_crusher', 'Skull Crusher (EZ)', 'triceps', 'ez', 0.4, 0],
  ['db_skull_crusher', 'Dumbbell Skull Crusher', 'triceps', 'db', 0.15, 0],
  ['tricep_pushdown', 'Tricep Pushdown (Bar)', 'triceps', 'cable', 0.45, 0],
  ['rope_pushdown', 'Rope Pushdown', 'triceps', 'cable', 0.4, 0],
  ['single_arm_pushdown', 'Single-Arm Cable Pushdown', 'triceps', 'cable', 0.18, 0],
  ['overhead_cable_ext', 'Overhead Cable Extension', 'triceps', 'cable', 0.35, 0],
  ['db_overhead_ext', 'Dumbbell Overhead Extension', 'triceps', 'db', 0.25, 0],
  ['tricep_kickback', 'Tricep Kickback', 'triceps', 'db', 0.1, 0],
  ['machine_tricep_ext', 'Machine Tricep Extension', 'triceps', 'machine', 0.45, 0],
  ['tricep_dip', 'Tricep Dip', 'triceps', 'bw', 1.2, 1, 1.0],
  ['bench_dip', 'Bench Dip', 'triceps', 'bw', 0.6, 0, 0.5],
  ['diamond_push_up', 'Diamond Push-Up', 'triceps', 'bw', 0.7, 1, 0.64],

  // ---- Peripheral: core
  ['cable_crunch', 'Cable Crunch', 'core', 'cable', 0.6, 0],
  ['ab_crunch_machine', 'Ab Crunch Machine', 'core', 'machine', 0.6, 0],
  ['hanging_leg_raise', 'Hanging Leg Raise', 'core', 'bw', 0.4, 0, 0.35],
  ['ab_wheel', 'Ab Wheel Rollout', 'core', 'bw', 0.5, 0, 0.5],
  ['decline_sit_up', 'Decline Sit-Up', 'core', 'bw', 0.5, 0, 0.45],
  ['russian_twist', 'Russian Twist', 'core', 'plate', 0.12, 0],
  ['pallof_press', 'Pallof Press', 'core', 'cable', 0.2, 0],
  ['woodchopper', 'Cable Woodchopper', 'core', 'cable', 0.25, 0],
  ['weighted_plank', 'Weighted Plank (reps = seconds)', 'core', 'plate', 0.25, 0],
  // ---- Peripheral: glutes
  ['hip_thrust', 'Barbell Hip Thrust', 'glutes', 'bb', 1.4, 1],
  ['machine_hip_thrust', 'Hip Thrust Machine', 'glutes', 'machine', 1.4, 1],
  ['glute_bridge', 'Barbell Glute Bridge', 'glutes', 'bb', 1.2, 1],
  ['cable_kickback', 'Cable Glute Kickback', 'glutes', 'cable', 0.15, 0],
  ['abductor_machine', 'Hip Abduction Machine', 'glutes', 'machine', 0.9, 0],
  ['kb_swing', 'Kettlebell Swing', 'glutes', 'kb', 0.35, 1],
  // ---- Peripheral: calves
  ['standing_calf_raise', 'Standing Calf Raise', 'calves', 'machine', 1.2, 0],
  ['seated_calf_raise', 'Seated Calf Raise', 'calves', 'machine', 0.8, 0],
  ['leg_press_calf', 'Leg Press Calf Raise', 'calves', 'machine', 1.5, 0],
  ['smith_calf_raise', 'Smith Machine Calf Raise', 'calves', 'smith', 1.0, 0],
  // ---- Peripheral: forearms
  ['wrist_curl', 'Wrist Curl', 'forearms', 'bb', 0.3, 0],
  ['reverse_wrist_curl', 'Reverse Wrist Curl', 'forearms', 'bb', 0.2, 0],
  ['reverse_curl', 'Reverse Curl', 'forearms', 'ez', 0.3, 0],
  ['farmer_carry', "Farmer's Carry (per hand)", 'forearms', 'db', 0.6, 1],
];

const EXERCISES = EX_RAW.map(([id, name, group, equip, std, compound, bwFrac]) =>
  ({ id, name, group, equip, std, compound: !!compound, bwFrac: bwFrac || 0, kind: 'strength' }));
const EX = Object.fromEntries(EXERCISES.map(e => [e.id, e]));

/* Cardio — MET values approximate the 2024 Adult Compendium of Physical Activities.
   kind: walk/run/cycle → speed-based calculation when distance + time are given (ACSM equations / cycling speed bands).
   dist: supports mileage; incline: supports grade %. */
const CARDIO = [
  { id: 'walking', name: 'Walking', met: 3.5, dist: 1, incline: 1, kind: 'walk' },
  { id: 'treadmill_walk', name: 'Treadmill Walk', met: 3.5, dist: 1, incline: 1, kind: 'walk' },
  { id: 'incline_walk', name: 'Incline Treadmill Walk', met: 6.0, dist: 1, incline: 1, kind: 'walk' },
  { id: 'hiking', name: 'Hiking', met: 6.0, dist: 1, incline: 1, kind: 'walk', floor: true },
  { id: 'rucking', name: 'Rucking (weighted walk)', met: 6.5, dist: 1, incline: 1, kind: 'walk', floor: true },
  { id: 'jogging', name: 'Jogging', met: 7.0, dist: 1, incline: 1, kind: 'run' },
  { id: 'running', name: 'Running', met: 9.8, dist: 1, incline: 1, kind: 'run' },
  { id: 'treadmill_run', name: 'Treadmill Run', met: 9.8, dist: 1, incline: 1, kind: 'run' },
  { id: 'trail_running', name: 'Trail Running', met: 9.0, dist: 1, incline: 1, kind: 'run', floor: true },
  { id: 'sprinting', name: 'Sprinting / Sprint Intervals', met: 14.0, dist: 1, incline: 1, kind: 'run', floor: true },
  { id: 'cycling', name: 'Cycling (outdoor)', met: 7.5, dist: 1, incline: 0, kind: 'cycle' },
  { id: 'mountain_biking', name: 'Mountain Biking', met: 8.5, dist: 1, incline: 0, kind: 'cycle', floor: true },
  { id: 'stationary_bike', name: 'Stationary Bike (moderate)', met: 6.8, dist: 1, incline: 0, kind: 'cycle' },
  { id: 'spin_class', name: 'Spin Class', met: 8.5, dist: 0, incline: 0 },
  { id: 'assault_bike', name: 'Air / Assault Bike', met: 10.0, dist: 0, incline: 0 },
  { id: 'elliptical', name: 'Elliptical', met: 5.0, dist: 1, incline: 1 },
  { id: 'rowing', name: 'Rowing Machine', met: 7.0, dist: 1, incline: 0 },
  { id: 'stair_climber', name: 'Stair Climber / StairMaster', met: 9.0, dist: 0, incline: 0 },
  { id: 'swimming', name: 'Swimming Laps', met: 7.0, dist: 1, incline: 0 },
  { id: 'jump_rope', name: 'Jump Rope', met: 11.8, dist: 0, incline: 0 },
  { id: 'hiit', name: 'HIIT / Circuit', met: 8.0, dist: 0, incline: 0 },
  { id: 'inline_skating', name: 'Inline Skating', met: 7.5, dist: 1, incline: 0 },
  { id: 'xc_skiing', name: 'Cross-Country Skiing', met: 9.0, dist: 1, incline: 1 },
  { id: 'kayaking', name: 'Kayaking / Canoeing', met: 5.0, dist: 1, incline: 0 },
].map(a => ({ ...a, type: 'cardio' }));

const SPORTS = [
  { id: 'pickleball', name: 'Pickleball', met: 5.0 },
  { id: 'fencing', name: 'Fencing', met: 6.0 },
  { id: 'climbing', name: 'Rock Climbing (rope)', met: 7.5 },
  { id: 'bouldering', name: 'Bouldering', met: 6.0 },
  { id: 'basketball', name: 'Basketball (game)', met: 8.0 },
  { id: 'basketball_casual', name: 'Basketball (shooting around)', met: 4.5 },
  { id: 'baseball', name: 'Baseball', met: 5.0 },
  { id: 'softball', name: 'Softball', met: 5.0 },
  { id: 'soccer', name: 'Soccer', met: 7.0 },
  { id: 'tennis_singles', name: 'Tennis (singles)', met: 8.0 },
  { id: 'tennis_doubles', name: 'Tennis (doubles)', met: 6.0 },
  { id: 'volleyball', name: 'Volleyball', met: 4.0 },
  { id: 'beach_volleyball', name: 'Beach Volleyball', met: 8.0 },
  { id: 'flag_football', name: 'Flag / Touch Football', met: 8.0 },
  { id: 'ice_hockey', name: 'Ice Hockey', met: 8.0 },
  { id: 'golf_walking', name: 'Golf (walking)', met: 4.8 },
  { id: 'golf_cart', name: 'Golf (cart)', met: 3.5 },
  { id: 'disc_golf', name: 'Disc Golf', met: 3.5 },
  { id: 'badminton', name: 'Badminton', met: 5.5 },
  { id: 'racquetball', name: 'Racquetball', met: 7.0 },
  { id: 'squash', name: 'Squash', met: 7.3 },
  { id: 'table_tennis', name: 'Table Tennis', met: 4.0 },
  { id: 'boxing_bag', name: 'Boxing (heavy bag)', met: 5.5 },
  { id: 'boxing_sparring', name: 'Boxing (sparring)', met: 7.8 },
  { id: 'martial_arts', name: 'Martial Arts / BJJ', met: 7.5 },
  { id: 'wrestling', name: 'Wrestling', met: 6.0 },
  { id: 'lacrosse', name: 'Lacrosse', met: 8.0 },
  { id: 'rugby', name: 'Rugby', met: 8.3 },
  { id: 'ultimate', name: 'Ultimate Frisbee', met: 8.0 },
  { id: 'yoga', name: 'Yoga', met: 2.8 },
  { id: 'power_yoga', name: 'Power / Vinyasa Yoga', met: 4.0 },
  { id: 'pilates', name: 'Pilates', met: 3.0 },
  { id: 'dance', name: 'Dancing', met: 5.0 },
  { id: 'skiing', name: 'Downhill Skiing', met: 5.3 },
  { id: 'snowboarding', name: 'Snowboarding', met: 5.3 },
  { id: 'surfing', name: 'Surfing', met: 3.0 },
  { id: 'skateboarding', name: 'Skateboarding', met: 5.0 },
  { id: 'paddleboarding', name: 'Stand-Up Paddleboarding', met: 6.0 },
  { id: 'bowling', name: 'Bowling', met: 3.0 },
  { id: 'archery', name: 'Archery', met: 4.3 },
].map(a => ({ ...a, type: 'sport', dist: 0, incline: 0 }));

const ACT = Object.fromEntries([...CARDIO, ...SPORTS].map(a => [a.id, a]));

// Searchable catalog for the builder (strength + cardio + sports)
const CATALOG = [
  ...EXERCISES.map(e => ({ id: e.id, name: e.name, type: 'strength', sub: `${GROUP_LABEL[e.group]} · ${EQUIP[e.equip]}` })),
  ...CARDIO.map(a => ({ id: a.id, name: a.name, type: 'cardio', sub: 'Cardio' + (a.dist ? ' · distance' : '') })),
  ...SPORTS.map(a => ({ id: a.id, name: a.name, type: 'sport', sub: 'Sport' })),
];

/* Demographic reference for the hexagon's "average" ring.
   Average body weight (lb) of the demographic is used so the ring reflects what a typical
   person in your group lifts, not a value scaled to your own body weight. */
const DEMO_BW = {
  male:   { '<20': 160, '20s': 185, '30s': 195, '40s': 200, '50s': 198, '60+': 192 },
  female: { '<20': 135, '20s': 160, '30s': 168, '40s': 172, '50s': 172, '60+': 166 },
};
const AGE_FACTOR = { '<20': 0.9, '20s': 1.0, '30s': 1.0, '40s': 0.93, '50s': 0.85, '60+': 0.75 };
// Female strength relative to male standards, by region
const FEMALE_FACTOR = { upper: 0.55, lower: 0.7 };
const LOWER_GROUPS = new Set(['legs', 'glutes', 'calves']);

/* Body measurement metrics */
const BODY_METRICS = [
  { key: 'weight', label: 'Weight', unit: 'lb' },
  { key: 'bodyFat', label: 'Body fat', unit: '%' },
  { key: 'waist', label: 'Waist', unit: 'in', hint: 'Level with your belly button, around the love handles. Relaxed, not sucked in. This is what the body-fat estimate uses' },
  { key: 'neck', label: 'Neck', unit: 'in' },
  { key: 'shoulders', label: 'Shoulders (around)', unit: 'in', hint: 'Tape all the way around the body at the widest point of both shoulders, arms relaxed at your sides' },
  { key: 'chest', label: 'Chest', unit: 'in' },
  { key: 'lats', label: 'Lats (under arms)', unit: 'in', hint: 'Tape around the upper back and chest just under the armpits, arms relaxed at your sides' },
  { key: 'hips', label: 'Hips', unit: 'in' },
  { key: 'biceps', label: 'Biceps', unit: 'in' },
  { key: 'triceps', label: 'Triceps', unit: 'in' },
  { key: 'forearm', label: 'Forearm', unit: 'in' },
  { key: 'wrist', label: 'Wrist', unit: 'in' },
  { key: 'thighs', label: 'Thighs', unit: 'in' },
  { key: 'calves', label: 'Calves', unit: 'in' },
  { key: 'head', label: 'Head (around ears)', unit: 'in' },
  // tailor's measurements (lengths, used for clothing sizes — not the wireframe)
  { key: 'sleeve', label: 'Sleeve length', unit: 'in', hint: 'From the center of the back of your neck, across the top of the shoulder and down to the wrist bone, arm relaxed at your side' },
  { key: 'shoulderWidth', label: 'Shoulder width', unit: 'in', hint: 'Across the back, from the outer edge of one shoulder bone to the other' },
  { key: 'inseam', label: 'Inseam', unit: 'in', hint: 'From the crotch straight down the inside of the leg to the floor, no shoes' },
];
const BM = Object.fromEntries(BODY_METRICS.map(m => [m.key, m]));

// Default circumferences for the wireframe when nothing is measured yet
const DEFAULT_BODY = {
  male:   { neck: 15.5, chest: 40, lats: 41, waist: 34, hips: 39, biceps: 13, triceps: 13, forearm: 11, wrist: 7, thighs: 22, calves: 15, head: 22.5 },
  female: { neck: 13, chest: 36, lats: 34, waist: 30, hips: 40, biceps: 11, triceps: 11, forearm: 9.5, wrist: 6, thighs: 22, calves: 14.5, head: 22 },
};

/* Nutrition label (FDA standard Nutrition Facts) */
const NUTRIENTS = [
  { key: 'calories', label: 'Calories', unit: 'kcal', main: 1 },
  { key: 'fat', label: 'Total Fat', unit: 'g', main: 1 },
  { key: 'satFat', label: 'Saturated Fat', unit: 'g', sub: 1 },
  { key: 'transFat', label: 'Trans Fat', unit: 'g', sub: 1 },
  { key: 'cholesterol', label: 'Cholesterol', unit: 'mg' },
  { key: 'sodium', label: 'Sodium', unit: 'mg' },
  { key: 'carbs', label: 'Total Carbohydrate', unit: 'g', main: 1 },
  { key: 'fiber', label: 'Dietary Fiber', unit: 'g', sub: 1 },
  { key: 'sugar', label: 'Total Sugars', unit: 'g', sub: 1 },
  { key: 'addedSugar', label: 'Added Sugars', unit: 'g', sub: 2 },
  { key: 'protein', label: 'Protein', unit: 'g', main: 1 },
  { key: 'vitD', label: 'Vitamin D', unit: 'mcg' },
  { key: 'calcium', label: 'Calcium', unit: 'mg' },
  { key: 'iron', label: 'Iron', unit: 'mg' },
  { key: 'potassium', label: 'Potassium', unit: 'mg' },
];
const NUT = Object.fromEntries(NUTRIENTS.map(n => [n.key, n]));
