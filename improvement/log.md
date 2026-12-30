# Improvement log

Last round: 2026-12-30T14:53Z

States: `proposed` → `testing` → `approved` (only a person approves). Target: `code`, `skill` or `person`.

| ID | Lesson | Evidence | Target | Count | State |
|---|---|---|---|---|---|
| L01 | A district missing from the table must not take another value. It must say "not coded, verify". | `zr-plus/zoningRules.js:130-141` falls back to FAR 2.2 and fixed heights | code | 1 | proposed |
| L02 | Removing a Revit view template does not clean the view: filters, overrides and style stay. One function should reset it. | Sheet session, 2026-12-13 | code | 1 | proposed |
| L03 | Rebuilding a sheet must not erase work. Each task deletes only what it made and draws it again. | Sheet session, 2026-12-13 | code | 1 | proposed |
| L04 | One-off tasks pile up. Prefer a few general functions, with project data outside the code. | Sheet session, 2026-12-13 | code | 1 | proposed |
| L05 | A duplicated view can keep a saved orientation and block cropping. | Sheet session, 2026-12-13; not confirmed as solved | code | 1 | proposed |
| L06 | Unit area ranges differ between office studies. Each range needs its source, page and whether it is net or gross. | Two studies use 300-350 sf for a studio, another uses 350-400 sf | person | 1 | proposed |
| L07 | A fixed number must not be presented as calculated. | `bautools/ZoningFloorArea/Services/NeuralGenerativeSolver.cs:242` and four similar lines | code | 1 | proposed |
| L08 | A tool must not write "OK" on a rule it did not measure. | `zr-plus/csvExporter.js:240-254` has "OK" as fixed text | code | 1 | proposed |
| L09 | A new lot must not arrive with another project's building. | `zr-plus/api/index.js:56-66` loads the same two buildings for every lot | code | 1 | proposed |
| L10 | HPD and UAP give different minimum areas. Which one applies depends on the program and how each one measures. | Two sources with different ranges in office studies | person | 1 | proposed |
| L11 | Everything delivered to the office is in English. | User correction, 2026-12-22 | skill | 1 | approved |
| L12 | Generated code goes to GitHub with run instructions for its stage. | User request, 2026-12-22 | skill | 1 | approved |
| L13 | Every stage sends its own Revit instructions. The AI sends one short call; geometry travels in a file and only changes are sent. | User request, 2026-12-22 | code | 1 | approved |
| L14 | Projects differ, so a stage is one data entry and one file that can be added without touching the rest. | User request, 2026-12-22 | skill | 1 | approved |
| L15 | The office name is written in capitals, with a vertical bar between AR and YE. | User correction, 2026-12-22 | person | 1 | approved |
| L16 | Text on screen was too long and the main button broke on a phone. Explanations open on hover or tap, and the page is tested as a person uses it on a phone. | User correction, 2026-12-22 | code | 1 | approved |
| L17 | A window at a side gap is legal only at 20 ft; a smaller gap is extra light. A generator must not count it for a room. | Critique round 1, ZR 23-372 | code | 1 | testing |
| L18 | A minimum stated as an average must not be applied unit by unit. | Critique round 1, ZR 27-16 | person | 1 | proposed |
| L19 | A button that improves the building shows what it will change, in every stage, before changing it. | Critique round 1 | code | 1 | testing |
| L20 | The page is criticised each time it is generated, before publishing. | User request, 2026-12-22 | skill | 1 | approved |
| L21 | Each stage has a basic set of sheets that can be added to or reduced, and Revit creates them. | User request, 2026-12-22 | code | 1 | approved |
| L22 | One building, one drawing. A second view with other controls confuses, and a viewer that scrolls away is not permanent. Each stage fits one screen. | User correction, 2026-12-22 | code | 1 | testing |
| L23 | Sheets go to Revit alone, as a short text with only the changes. Code does the work and the skill only runs it. | User request, 2026-12-22 | code | 1 | testing |
| L24 | A tool moved to a new place is tested there with a difficult case before it is delivered. Follow the lot is now tested with a slanted lot in three stages. | Delivered untested, 2026-12-22 | code | 1 | testing |
| L25 | A lot with four sides is not always a rectangle. Compare its area with its box, never count its sides. Massing gave a false failure on slanted lots. | Improvement round, 2026-12-22 | code | 1 | testing |
| L26 | One good sample hides weak cases. Measure narrow, corner and deep lots too, on every change. | Review of all stages, 2026-12-22 | code | 1 | testing |
| L27 | A field name that means something to the page must not be used for something else. Feasibility used the name of a reason to wait and never reached Revit. | Review of all stages, 2026-12-22 | code | 1 | testing |
| L28 | One set of starting values does not fit every lot. Measure the options on the real lot and start from the best, and never touch a building a person already changed. | Nine lots measured, 2026-12-22 | code | 1 | testing |
| L29 | A recommendation must say what does not work in it. The best path did not count units whose rooms do not fit. | Review of the paths, 2026-12-22 | code | 1 | testing |
| L30 | A drawing tied to the scroll follows it with a short delay and is a pure function of its position. Direct scroll moved in 22 jumps, the damped one in about 150 small steps. | Scroll drawing, 2026-12-22 | code | 1 | testing |
| L31 | A drawing must not state what nobody decided. The mix drawn as layers of the building read as a layout, and sizes nobody chose looked settled. Draw targets as a chart and open decisions without colour. | Critique of the drawing in the stages, 2026-12-22 | code | 1 | testing |
| L32 | Test the file for Revit with every saved project, not only the sample. A building in E used one core name twice and Revit would have refused all of it. | Saved projects sent to the imitation of Revit, 2026-12-22 | code | 1 | testing |
| L33 | A control sits beside the drawing it changes, shows the value before and after, and no message covers it. | User request and critique, 2026-12-22 | code | 1 | testing |
| L34 | Whatever goes inside a unit is placed in the coordinates of the unit, never of the building. Doors placed by the building opened onto the tub in mirrored units of one type. | Critique of the unit types, 2026-12-23 | code | 1 | testing |
| L35 | Test the page a few screens at a time. Twenty at once made good pages fail and hid a real fault: marks on the phone so close that a finger touched the next one. | Tests of the unit types, 2026-12-23 | code | 1 | testing |
| L36 | When a list gets shorter, move what is left out to one side. Never let the open item take the number of another. | Critique of several buildings, 2026-12-23 | code | 1 | testing |
| L37 | A check that says "complies" needs a measured number beside it. A tick for 40 ft came from the button, not from the distance. | Critique of several buildings, 2026-12-23 | code | 1 | testing |
| L38 | Geometry is tested with many invented lots, not with three chosen ones. The faults were on lots nobody had drawn. | Quality control of several buildings, 2026-12-23 | code | 1 | testing |
| L39 | A result is measured over a range before it is announced. The first figure for floor area lost was true at one building depth only; now two lots and three more depths are in the test. | Core comparison, 2026-12-23 | code | 1 | testing |
| L40 | Compare each zoning sheet with one the office already made. Three gaps showed in one comparison that no test had found: the eligible site rule, the area of an existing building and the limit of an overlay. | Comparison with an office sheet, 2026-12-23 | code | 1 | testing |
| L41 | The last line of a test run must say FAILED. It said how many passed, so one failure went unseen until the count was compared. | Zoning PDF test, 2026-12-23 | code | 1 | testing |
| L42 | One rear yard for every height hides floor area. A rear yard of 20 ft up to 75 ft high and 30 ft above needs a step in the back wall, which Concept now draws. | Comparison with an office massing, 2026-12-23 | code | 1 | testing |
| L43 | A share of the gross that counts as zoning floor area is a guess until it is measured. Office layouts gave a different share than the one typed. List each deduction with its area. | Comparison with office layouts, 2026-12-23 | code | 1 | testing |
| L44 | Fixed minimum frontages per unit type hide plans that work. Count windows of 8 ft rooms and the area behind the core instead. | Comparison with office layouts, 2026-12-23 | code | 1 | testing |
| L45 | The change propagation test was left out of the usual checks, so it stayed wrong after the stage Unit types was added. Run every test file of the repository before a delivery. | Improvement round, 2026-12-23 | code | 1 | testing |
| L46 | Two cores on one side of the corridor cost a unit or more per floor. With the elevators on one side and the stair on the other, both in the middle, units wrap behind each of them. Compare this core before saying that a mix does not fit. | Comparison with office layouts, 2026-12-23 | code | 1 | testing |
| L47 | A room at the end of a corridor can hide the door of the last units. Check that every door opens onto the corridor that is left, not onto its full length. | Seen on the drawn plan, 2026-12-23 | code | 1 | testing |
| L48 | A project opened before stays saved in the browser, so an improved version of it was never seen and nobody was told. Each study now carries its revision and the page offers the newer one, keeping the copy. | The user, about a height that did not change, 2026-12-23 | code | 1 | testing |
| L49 | A plan the office already drew has to fit in the page as it is. Search alone gave other floors, so each floor can now be typed or dragged: units, rooms, widths, the end of the corridor. Areas are always measured, never typed. | The user, office layouts, 2026-12-23 | code | 1 | testing |
| L50 | A row that adds up several buildings must show the same thing as the rows above it. The buildings showed the target and the total showed what was drawn. | The user, Unit mix, 2026-12-23 | code | 1 | testing |
| L51 | Leave the seismic gap from the first plan: 1 in for every 50 ft of height, between our buildings and at each lot line with a neighbor. Added late, it changes every width. | The user, 2026-12-23 | code | 1 | testing |
| L52 | Early deductions are an assumption and must look like one: 15% at first, line by line, and the ones measured on the plans take their place. | The user, Unit mix, 2026-12-23 | code | 1 | testing |
| L53 | Draw the whole floor with the layout of every unit, wall by wall. Seen alone, a two bedroom in a dormer looked right; on the whole floor its bedroom went 9 in into the outside wall and into the unit beside it. A test now checks every room against the walls of its unit. | Floor plans, 2026-12-23 | code | 1 | testing |
| L54 | The original of a project is never written again. A change is kept apart until the person saves it as a version or discards it, and a test fails if the file of an original or its units, floors, height or floor area change. | The user, 2026-12-23 | code | 1 | testing |
| L55 | A set of plans that is already drawn is read from the vectors of its PDF, never typed or drawn again: every unit has to give the area of its own label before it goes in. | Projects of the office, 2026-12-23 | code | 1 | testing |
| L56 | A real project with buildings that stay finds what invented lots do not: lot coverage was counting the building to be demolished, so no floor fit. Each new project is also a test, and its case stays as an invented example. | Second project from a PDF, 2026-12-23 | code | 1 | testing |
| L57 | Versions that make themselves fill the list with names nobody chose. A change waits as "Unsaved changes", and the person decides to save it as a version or discard it. | The user, 2026-12-23 | code | 1 | testing |
| L58 | A drawing can be right where the page's own rules say no: upper floors over a neighbor of the same zoning lot, no rear yard at a corner, a whole corridor deducted. The page measures what is special and asks a person, it does not fail it or stay silent. | Third project from a PDF, 2026-12-24 | code | 1 | testing |
| L59 | A new kind of project can be right and still slow: rooms read from a drawing were measured again in four stages, 2 seconds for each change. Time every project before a delivery, not only its figures. | Review of all projects, 2026-12-24 | code | 1 | testing |
| L60 | A project can arrive at three depths: every floor drawn, some floors drawn, or floor areas only. Say which one it is and leave what has no plan as "not measured", never as a failure and never as invented units. And a unit without windows after reading a PDF is a reading error until the sheet says otherwise. | Four projects added, 2026-12-28 | code | 1 | testing |
| L61 | Compare the first numbers of every new lot with the office sheet, even when the project has no building yet. A narrow lot at an angle showed a floor area 20 times too small that no earlier lot had shown. A correction like this stays inside the case that fails: the wide version changed two older projects. | One lot study added, 2026-12-28 | code | 1 | testing |
| L62 | When a set brings its own maximum, divide it by the lot area before using it. One set carried a maximum above the FAR of its district and said it was not checked again. Show both numbers and ask; do not pick one. | Three towers added, 2026-12-29 | person | 1 | testing |
| L63 | Unit plans can be read from black and white PDFs: walls by their lines, doors by leaf and swing, rooms as closed regions, and each unit as the rooms its doors join. Compare each unit with its printed net area. Following the doors also finds plan mistakes: a studio whose door opened into the next unit. | Unit plans of three towers, 2026-12-30 | code | 1 | testing |
| L64 | What a person saw by eye in one plan becomes a check for all: each front door of a drawn unit must touch the corridor. A check that skips what it cannot measure must say "not measured", never pass: a floor with no corridor drawn passed in the first version. | Unit plans of three towers and quality control, 2026-12-30 | code | 1 | testing |
