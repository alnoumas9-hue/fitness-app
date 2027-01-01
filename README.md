# Five-day strength
Bilingual (Arabic/English) workout app: 25 exercises with animated 3D anatomy, guided workouts, tracking.
Static site: serve this folder over HTTPS (any host). `sw.js` caches everything for offline use; bump `V` in it on each release.
- `js/data1.js`, `js/data2.js`: programme, exercises, muscles; `js/data3.js`: warm-up and stretching moves (both languages)
- `js/engine.js`: skinned body, inverse kinematics, equipment; `js/motions.js`: one motion per exercise
- `js/app.js`: pages, workout mode, storage
- `tools/build_body.py`: builds `assets/body.js` from BodyParts3D; `tools/thumbs.js`: library pictures
- `tests/run.js <part>`: motion, pages-ar, pages-en, controls, workout, data, home, flow, moves, offline
Body model: BodyParts3D, (c) The Database Center for Life Science licensed under CC Attribution 4.0 International. three.js: MIT.
