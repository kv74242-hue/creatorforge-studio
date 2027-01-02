import tempfile
import unittest
from pathlib import Path
from fastapi.testclient import TestClient

from backend.config import SFX_DIR
from backend.media_tools import clean_words, find_best_clips, generate_ass_captions, generate_srt_file
from backend.optimizer import _build_crop_x_expr
from backend.server import app
from backend.story_compiler import SFX_MAP, VALID_BACKGROUNDS, compile_storyboard


class CreatorForgeTests(unittest.TestCase):
    def test_clean_words_glues_punctuation_and_hyphens(self) -> None:
        raw = [
            {"word": "Para", "start": 0.0, "end": 0.25},
            {"word": "-aramid", "start": 0.25, "end": 0.55},
            {"word": "vest", "start": 0.56, "end": 0.8},
            {"word": ",", "start": 0.8, "end": 0.85},
            {"word": "don", "start": 0.9, "end": 1.1},
            {"word": "'t", "start": 1.1, "end": 1.25},
        ]
        out = clean_words(raw)
        self.assertEqual([w["word"] for w in out], ["Para-aramid", "vest,", "don't"])

    def test_captions_generation(self) -> None:
        words = [
            {"word": "Kevlar", "start": 0.0, "end": 0.4},
            {"word": "stops", "start": 0.42, "end": 0.8},
            {"word": "bullets.", "start": 0.82, "end": 1.3},
        ]
        with tempfile.TemporaryDirectory() as td:
            p_ass = generate_ass_captions(words, 2.0, Path(td) / "out.ass", preset_id="hormozi")
            p_srt = generate_srt_file(words, Path(td) / "out.srt")
            self.assertIn("KEVLAR", p_ass.read_text(encoding="utf-8"))
            srt_txt = p_srt.read_text(encoding="utf-8")
            self.assertIn("00:00:00,000 -->", srt_txt)
            self.assertIn("Kevlar stops", srt_txt)
            self.assertIn("bullets.", srt_txt)

    def test_sfx_assets_exist(self) -> None:
        for key, filename in SFX_MAP.items():
            self.assertTrue((SFX_DIR / filename).exists(), f"Missing SFX asset for {key}: {filename}")

    def test_storyboard_compiler_offline_props_and_bgs(self) -> None:
        sb = compile_storyboard(
            script="Earth orbits around the Sun in space.\nA racing car speeds past the mountain peak.",
            style="zach_3d",
            aspect="16:9",
            script_engine="builtin",
        )
        self.assertEqual(len(sb["scenes"]), 2)
        self.assertIn("planet", sb["scenes"][0]["props"])
        self.assertIn("car", sb["scenes"][1]["props"])
        for sc in sb["scenes"]:
            self.assertIn(sc["background"], VALID_BACKGROUNDS)

    def test_rick_2d_storyboard_continuity_and_props(self) -> None:
        sb = compile_storyboard(
            script="He slid his card into an ATM at night.\nTwo guards spotted him and threw him in jail with a cellmate.",
            style="rick_2d",
            aspect="9:16",
            script_engine="builtin",
        )
        self.assertEqual(len(sb["scenes"]), 2)
        self.assertIn("card", sb["scenes"][0]["props"])
        self.assertEqual(sb["scenes"][1]["background"], "jail")
        self.assertEqual(len(sb["scenes"][1]["characters"]), 2)

    def test_crop_pan_expression(self) -> None:
        expr = _build_crop_x_expr([(0.0, 120), (1.0, 320), (2.0, 520)], max_x=800)
        self.assertIsInstance(expr, str)
        self.assertIn("if(lt(t,", expr)

    def test_highlight_finder(self) -> None:
        tr = {
            "duration": 30.0,
            "audio_rms": [0.4] * 30,
            "segments": [{"start": 0.0, "end": 28.0, "text": "Why do rockets curve sideways right after launching into orbit?"}],
        }
        clips = find_best_clips(tr)
        self.assertEqual(len(clips), 1)
        self.assertGreaterEqual(clips[0]["score"], 50)

    def test_any_topic_universal_pose_and_prompt_routing(self) -> None:
        sb = compile_storyboard(
            prompt="What if gravity reversed for ten seconds?",
            style="rick_2d",
            aspect="9:16",
            target_seconds=28,
            script_engine="builtin",
        )
        self.assertGreaterEqual(len(sb["scenes"]), 5)
        self.assertNotIn("if what if", sb["scenes"][0]["narration"].lower())
        self.assertTrue(any(sc["characters"][0]["pose"] for sc in sb["scenes"]))
        self.assertEqual(sb["scenes"][0]["characters"][0]["wardrobe"], "hoodie")

    def test_api_smoke(self) -> None:
        client = TestClient(app)
        self.assertEqual(client.get("/api/health").json()["ok"], True)
        self.assertEqual(client.get("/api/library").status_code, 200)
        self.assertGreaterEqual(len(client.get("/api/anim/voices").json()["voices"]), 8)
        self.assertIn("youtube", client.get("/api/accounts").json())

    def test_offline_tts_fallback_produces_wav(self) -> None:
        import math
        import struct
        import wave
        from unittest.mock import patch
        from backend.tts_tools import synthesize_line

        def _fake_sapi(_txt: str, raw_wav: Path, _rate: int) -> bool:
            with wave.open(str(raw_wav), "wb") as wf:
                wf.setnchannels(1)
                wf.setsampwidth(2)
                wf.setframerate(22050)
                frames = b"".join(struct.pack("<h", int(8000 * math.sin(i * 0.08))) for i in range(16000))
                wf.writeframes(frames)
            return True

        with tempfile.TemporaryDirectory() as td:
            wav_p = Path(td) / "fallback.wav"
            with patch("backend.tts_tools._synth_async", side_effect=RuntimeError("offline")), \
                 patch("backend.tts_tools._offline_tts_fallback", side_effect=_fake_sapi):
                dur = synthesize_line("Testing offline fallback narration.", wav_p)
            self.assertTrue(wav_p.exists())
            self.assertGreater(dur, 0.5)


    def test_saas_access_key_guard(self) -> None:
        import os
        client = TestClient(app)
        old = os.environ.get("CREATORFORGE_ACCESS_KEY")
        try:
            os.environ["CREATORFORGE_ACCESS_KEY"] = "secret-test-key"
            self.assertEqual(client.get("/api/health").status_code, 200)
            self.assertEqual(client.get("/api/library").status_code, 401)
            self.assertEqual(client.get("/api/library", headers={"X-API-Key": "secret-test-key"}).status_code, 200)
        finally:
            if old is None:
                os.environ.pop("CREATORFORGE_ACCESS_KEY", None)
            else:
                os.environ["CREATORFORGE_ACCESS_KEY"] = old

    def test_headless_open_folder_and_token_validation(self) -> None:
        import os
        client = TestClient(app)
        old_host = os.environ.get("CREATORFORGE_HOST")
        try:
            os.environ["CREATORFORGE_HOST"] = "0.0.0.0"
            res = client.post("/api/library/open-folder")
            self.assertEqual(res.status_code, 200)
            self.assertTrue(res.json()["headless"])
        finally:
            if old_host is None:
                os.environ.pop("CREATORFORGE_HOST", None)
            else:
                os.environ["CREATORFORGE_HOST"] = old_host
        self.assertEqual(client.post("/api/accounts/youtube/token", json={"token_json": "{}"}).status_code, 400)

    def test_extract_json_scenes_handles_fences(self) -> None:
        from backend.story_compiler import _extract_json_scenes
        fenced = '```json\n{"scenes": [{"narration": "A"}, {"narration": "B"}, {"narration": "C"}]}\n```'
        out = _extract_json_scenes(fenced)
        self.assertIsNotNone(out)
        self.assertEqual(len(out), 3)

    def test_align_whisper_strips_trailing_hallucination(self) -> None:
        from backend.anim_renderer import align_whisper_words_to_script
        raw = [
            {"word": "Truth", "start": 0.0, "end": 0.3},
            {"word": "mode", "start": 0.3, "end": 0.6},
            {"word": "stays", "start": 0.6, "end": 0.9},
            {"word": "on.", "start": 0.9, "end": 1.2},
            {"word": "We'll", "start": 1.4, "end": 1.6},
            {"word": "see", "start": 1.6, "end": 1.8},
            {"word": "you", "start": 1.8, "end": 2.0},
            {"word": "in.", "start": 2.0, "end": 2.2},
        ]
        cleaned, mapping = align_whisper_words_to_script(raw, ["Truth", "mode", "stays", "on."])
        self.assertEqual([w["word"] for w in cleaned], ["Truth", "mode", "stays", "on."])
        self.assertEqual(max(mapping.values()), 3)

    def test_space_and_active_pose_routing(self) -> None:
        from backend.story_compiler import compile_storyboard
        sb = compile_storyboard(
            script="Astronauts in space check their orbiting satellite.\nWaves ripple across the ocean surface below.\nSnowy mountains rise past jagged peaks.",
            style="rick_2d",
            script_engine="builtin",
        )
        self.assertEqual(sb["scenes"][0]["background"], "space")
        self.assertEqual(sb["scenes"][1]["background"], "ocean")
        self.assertEqual(sb["scenes"][2]["background"], "mountain")
        self.assertTrue(sb["scenes"][0]["characters"][0]["pose"])
        self.assertTrue(sb["scenes"][1]["characters"][0]["pose"])

    def test_invisibility_physics_sets_and_hollow_clothes_routing(self) -> None:
        sb = compile_storyboard(
            prompt="What if you can turn invisible at will?",
            script=(
                "You snap in the bathroom mirror and vanish into thin air.\n"
                "Photons pass straight through a transparent retina leaving you blind.\n"
                "Groping pitch black you slam into a street pole.\n"
                "Your clothes stay solid like a headless hoodie walking in the living room.\n"
                "Falling raindrops and muddy footprints expose you on thermal cameras."
            ),
            style="rick_2d",
            script_engine="builtin",
        )
        self.assertEqual([s["background"] for s in sb["scenes"]], [
            "mirror_room", "eye_optics", "blind_street", "modern_lounge", "rain_thermal"
        ])
        self.assertEqual(sb["scenes"][0]["characters"][0]["invisible"], "fade")
        self.assertEqual(sb["scenes"][0]["characters"][0]["pose"], "snap_vanish")
        self.assertEqual(sb["scenes"][2]["characters"][0]["pose"], "stumble_bump")
        self.assertEqual(sb["scenes"][3]["characters"][0]["invisible"], "hollow_clothes")

    def test_universal_topic_no_stale_bedroom_or_atm_and_auto_callout(self) -> None:
        sb_grav = compile_storyboard(
            prompt="What if gravity disappeared for 10 seconds?",
            style="rick_2d",
            target_seconds=30,
            script_engine="builtin",
        )
        bgs = {s["background"] for s in sb_grav["scenes"]}
        self.assertNotIn("dark_bedroom", bgs)
        self.assertNotIn("atm_insert", bgs)
        self.assertIn("modern_lounge", bgs)
        sb_zach = compile_storyboard(
            prompt="How bullets stop on Kevlar at 500 m/s",
            script="A bullet strikes Kevlar fiber at 500 m/s before dispersing 95% energy.",
            style="zach_3d",
            script_engine="builtin",
        )
        self.assertTrue(sb_zach["scenes"][0]["callout"])

    def test_saas_queue_backpressure_and_health_metrics(self) -> None:
        from unittest.mock import patch
        from backend.server import api_anim_render, AnimRenderReq
        from fastapi import HTTPException

        client = TestClient(app)
        h = client.get("/api/health").json()
        self.assertIn("active_jobs", h)
        self.assertIn("queued_jobs", h)
        self.assertIn("max_workers", h)
        self.assertIn("auth_enabled", h)
        with patch("backend.server.jobs.active_counts", return_value={"queued": 10, "running": 2, "active_total": 12}):
            with self.assertRaises(HTTPException) as ctx:
                api_anim_render(AnimRenderReq(storyboard={"title": "busy", "scenes": [{"narration": "hi"}]}), request=None)  # type: ignore[arg-type]
            self.assertEqual(ctx.exception.status_code, 429)

    def test_saas_workspace_library_isolation(self) -> None:
        import json
        import os
        from backend.config import CLIPS_DIR

        from unittest.mock import patch
        f_a = CLIPS_DIR / "_test_ws_a.mp4"
        f_b = CLIPS_DIR / "_test_ws_b.mp4"
        old_iso = os.environ.get("CREATORFORGE_SAAS_ISOLATE")
        try:
            f_a.write_bytes(b"a")
            f_a.with_suffix(".meta.json").write_text(json.dumps({"ws": "ws_alpha"}), encoding="utf-8")
            f_b.write_bytes(b"b")
            f_b.with_suffix(".meta.json").write_text(json.dumps({"ws": "ws_beta"}), encoding="utf-8")
            os.environ["CREATORFORGE_SAAS_ISOLATE"] = "1"
            client = TestClient(app)
            with patch(
                "backend.server.probe_media",
                side_effect=lambda p: {"filename": p.name, "width": 1080, "height": 1920, "duration": 2.0},
            ):
                items_a = client.get("/api/library", headers={"X-Workspace": "ws_alpha"}).json()
                self.assertIn("_test_ws_a.mp4", [i["filename"] for i in items_a])
                self.assertNotIn("_test_ws_b.mp4", [i["filename"] for i in items_a])
                res_forbidden = client.delete("/api/library/clips/_test_ws_b.mp4", headers={"X-Workspace": "ws_alpha"})
                self.assertEqual(res_forbidden.status_code, 403)
        finally:
            if old_iso is None:
                os.environ.pop("CREATORFORGE_SAAS_ISOLATE", None)
            else:
                os.environ["CREATORFORGE_SAAS_ISOLATE"] = old_iso
            for p in (f_a, f_a.with_suffix(".meta.json"), f_b, f_b.with_suffix(".meta.json")):
                p.unlink(missing_ok=True)

    def test_periodic_retention_prunes_expired_media_and_sidecars(self) -> None:
        import os
        import time
        from backend.config import CLIPS_DIR
        from backend.server import _prune_stale_files

        old_f = CLIPS_DIR / "_test_expired_retention.mp4"
        old_meta = old_f.with_suffix(".meta.json")
        old_srt = old_f.with_suffix(".srt")
        old_ret = os.environ.get("CREATORFORGE_RETENTION_HOURS")
        try:
            old_f.write_bytes(b"old")
            old_meta.write_text('{"ws": "default"}', encoding="utf-8")
            old_srt.write_text("1\n00:00:00,000 --> 00:00:01,000\nhi\n", encoding="utf-8")
            past = time.time() - 3 * 3600
            os.utime(old_f, (past, past))
            os.environ["CREATORFORGE_RETENTION_HOURS"] = "1"
            _prune_stale_files(force=True)
            self.assertFalse(old_f.exists())
            self.assertFalse(old_meta.exists())
            self.assertFalse(old_srt.exists())
        finally:
            if old_ret is None:
                os.environ.pop("CREATORFORGE_RETENTION_HOURS", None)
            else:
                os.environ["CREATORFORGE_RETENTION_HOURS"] = old_ret
            for p in (old_f, old_meta, old_srt):
                p.unlink(missing_ok=True)

    def test_saas_workspace_account_isolation(self) -> None:
        import json
        import os
        import shutil
        from backend.config import ACCOUNTS_DIR

        old_iso = os.environ.get("CREATORFORGE_SAAS_ISOLATE")
        ws_a_dir = ACCOUNTS_DIR / "ws_acct_a"
        ws_b_dir = ACCOUNTS_DIR / "ws_acct_b"
        try:
            os.environ["CREATORFORGE_SAAS_ISOLATE"] = "1"
            client = TestClient(app)
            tok_a = json.dumps({"token": "tok_alpha", "refresh_token": "ref_a"})
            res_a = client.post("/api/accounts/youtube/token", json={"token_json": tok_a}, headers={"X-Workspace": "acct_a"})
            self.assertEqual(res_a.status_code, 200)
            self.assertTrue((ws_a_dir / "youtube_token.json").exists())
            self.assertFalse((ws_b_dir / "youtube_token.json").exists())
            st_b = client.get("/api/accounts", headers={"X-Workspace": "acct_b"}).json()
            self.assertFalse(st_b["youtube"]["connected"])
            client.post("/api/accounts/youtube/disconnect", headers={"X-Workspace": "acct_b"})
            self.assertTrue((ws_a_dir / "youtube_token.json").exists())
        finally:
            if old_iso is None:
                os.environ.pop("CREATORFORGE_SAAS_ISOLATE", None)
            else:
                os.environ["CREATORFORGE_SAAS_ISOLATE"] = old_iso
            shutil.rmtree(ws_a_dir, ignore_errors=True)
            shutil.rmtree(ws_b_dir, ignore_errors=True)

    def test_caption_blank_words_and_meta_srt_fallback(self) -> None:
        from unittest.mock import patch
        from backend.config import CLIPS_DIR
        from backend.media_tools import generate_srt_file
        srt_tmp = CLIPS_DIR / "_test_meta_clip.srt"
        mp4_tmp = CLIPS_DIR / "_test_meta_clip.mp4"
        try:
            generate_srt_file(
                [
                    {"word": "Hello", "start": 0.0, "end": 0.4},
                    {"word": "   ", "start": 0.4, "end": 0.5},
                    {"word": "world.", "start": 0.5, "end": 0.9},
                ],
                srt_tmp,
            )
            self.assertEqual(srt_tmp.read_text(encoding="utf-8").count("-->"), 1)
            self.assertIn("Hello world.", srt_tmp.read_text(encoding="utf-8"))
            mp4_tmp.write_bytes(b"mock")
            client = TestClient(app)
            with patch("backend.server.generate_social_metadata", return_value={"title": "OK", "caption": "Cap", "tags": []}) as mk:
                res = client.post("/api/publish/generate-meta", json={"title_hint": "Clip", "media_url": "/media/clips/_test_meta_clip.mp4"})
                self.assertEqual(res.status_code, 200)
                self.assertIn("Hello world.", mk.call_args[0][1])
        finally:
            srt_tmp.unlink(missing_ok=True)
            mp4_tmp.unlink(missing_ok=True)

    def test_how_why_grammar_wave_physics_and_domain_routing(self) -> None:
        prompts = [
            "How do noise-canceling headphones work?",
            "Why do onions make us cry?",
            "How does Wi-Fi travel through walls?",
            "Why is the sky blue?",
        ]
        for st in ("rick_2d", "zach_3d", "kinetic"):
            for p in prompts:
                sb = compile_storyboard(prompt=p, style=st, target_seconds=26, script_engine="builtin")
                self.assertGreaterEqual(len(sb["scenes"]), 5)
                joined = " ".join(sc["narration"].lower() for sc in sb["scenes"])
                for bad in ("day how ", "day why ", "wondered about how ", "wondered about why ", "turns out how "):
                    self.assertNotIn(bad, joined, msg=f"Bad grammar {bad!r} in {st} for {p!r}")

        anc = compile_storyboard(prompt="How do noise-canceling headphones work?", style="rick_2d", target_seconds=28, script_engine="builtin")
        bgs = [sc["background"] for sc in anc["scenes"]]
        self.assertIn("wave_physics", bgs)
        self.assertNotIn("bakery_shop", bgs)
        for sc in anc["scenes"]:
            h0 = sc["characters"][0]
            self.assertFalse(h0.get("invisible"), msg="Wave script must not ghostly-vanish character")
            self.assertTrue(h0.get("headphones"), msg="Headphones prompt should equip 3D headphones")
            self.assertNotIn(h0.get("pose"), ("hold_phone", "stumble_bump"))
            if sc["background"] == "wave_physics":
                self.assertNotIn(sc["camera"], ("zoom_in", "close_up", "closeup"))

        flight = compile_storyboard(
            prompt="What if an airplane cabin lost pressure at thirty thousand feet?",
            style="rick_2d",
            target_seconds=24,
            script_engine="builtin",
        )
        flight_bgs = [sc["background"] for sc in flight["scenes"]]
        self.assertIn("airplane", flight_bgs)
        self.assertNotIn("modern_lounge", flight_bgs)
        self.assertFalse(flight["scenes"][0]["characters"][0].get("gold_chain"))

        bio = compile_storyboard(prompt="Why do we dream?", style="rick_2d", target_seconds=24, script_engine="builtin")
        self.assertTrue(bio["scenes"][0]["narration"].startswith("Why do we dream?"))
        for sc in bio["scenes"]:
            if sc["background"] in ("lab", "space"):
                self.assertNotIn(sc["camera"], ("zoom_in", "close_up", "closeup"))

        volc = compile_storyboard(prompt="Why do volcanoes erupt?", style="rick_2d", target_seconds=24, script_engine="builtin")
        self.assertTrue(volc["scenes"][0]["narration"].startswith("Why do volcanoes erupt?"))
        self.assertIn("mountain", [sc["background"] for sc in volc["scenes"]])

        sky = compile_storyboard(prompt="Why is the sky blue?", style="rick_2d", target_seconds=24, script_engine="builtin")
        self.assertTrue(sky["scenes"][0]["narration"].startswith("Why is the sky blue?"))
        self.assertIn("lab", [sc["background"] for sc in sky["scenes"]])

        ai_sb = compile_storyboard(prompt="How does AI work?", style="rick_2d", target_seconds=24, script_engine="builtin")
        self.assertTrue(ai_sb["scenes"][0]["narration"].startswith("How does AI work?"))
        self.assertIn("server_room", [sc["background"] for sc in ai_sb["scenes"]])

    def test_optimizer_mutates_with_valid_cameras_and_preserves_space(self) -> None:
        from backend.optimizer import mutate_storyboard_for_quality
        sb = compile_storyboard(prompt="What happens inside a black hole?", style="rick_2d", target_seconds=24, script_engine="builtin")
        space_idxs = [i for i, s in enumerate(sb["scenes"]) if s["background"] == "space"]
        self.assertTrue(space_idxs)
        mutated, notes = mutate_storyboard_for_quality(sb, {"low_motion_scenes": [0, 1, 2, 3], "issues": ["dark_exposure"]})
        self.assertTrue(notes)
        for i in range(4):
            self.assertIn(mutated["scenes"][i]["camera"], ("orbit", "pan_right", "pull", "pan_left"))
        for idx in space_idxs:
            self.assertEqual(mutated["scenes"][idx]["background"], "space")

    def test_clipper_download_tags_workspace_sidecar(self) -> None:
        import os
        import time
        from unittest.mock import patch
        from backend.config import UPLOADS_DIR
        dl_tmp = UPLOADS_DIR / "_test_dl_ws.mp4"
        meta_tmp = dl_tmp.with_suffix(".meta.json")
        old_iso = os.environ.get("CREATORFORGE_SAAS_ISOLATE")
        try:
            os.environ["CREATORFORGE_SAAS_ISOLATE"] = "1"
            dl_tmp.write_bytes(b"mock")
            client = TestClient(app)
            with patch("backend.server.download_video_job", return_value={"path": str(dl_tmp), "url": "/media/uploads/_test_dl_ws.mp4"}):
                res = client.post("/api/clipper/download", json={"url": "https://example.com/v.mp4"}, headers={"X-Workspace": "tenant_dl"})
                self.assertEqual(res.status_code, 200)
                jid = res.json()["job_id"]
                import time
                for _ in range(30):
                    st = client.get(f"/api/jobs/{jid}").json()
                    if st["status"] in ("done", "error"):
                        break
                    time.sleep(0.05)
                self.assertEqual(st["status"], "done")
            self.assertTrue(meta_tmp.exists())
            self.assertIn("tenant_dl", meta_tmp.read_text(encoding="utf-8"))
        finally:
            if old_iso is None:
                os.environ.pop("CREATORFORGE_SAAS_ISOLATE", None)
            else:
                os.environ["CREATORFORGE_SAAS_ISOLATE"] = old_iso
            dl_tmp.unlink(missing_ok=True)
            meta_tmp.unlink(missing_ok=True)

    def test_sixty_second_mughal_alternate_history_routing(self) -> None:
        sb = compile_storyboard(
            prompt="what if the mughals never invavded india",
            style="rick_2d",
            target_seconds=60,
            script_engine="builtin",
        )
        self.assertGreaterEqual(len(sb["scenes"]), 13)
        self.assertGreaterEqual(sb["duration"], 52.0)
        bgs = [sc["background"] for sc in sb["scenes"]]
        self.assertIn("history_map", bgs)
        self.assertIn("heritage_monument", bgs)
        self.assertIn("mountain", bgs)
        self.assertIn("ocean", bgs)
        joined = " ".join(sc["narration"].lower() for sc in sb["scenes"])
        self.assertNotIn("invavded", joined)
        self.assertNotIn("bakery_shop", bgs)
        for i in range(1, len(bgs)):
            self.assertNotEqual(bgs[i], bgs[i - 1], msg=f"Adjacent duplicate background {bgs[i]!r} at scene {i+1}")
        for sc in sb["scenes"]:
            self.assertFalse(sc["characters"][0].get("invisible"))
            if sc["background"] in ("history_map", "heritage_monument"):
                self.assertNotIn(sc["camera"], ("zoom_in", "close_up", "closeup", "low_angle", "atm_close"))

        dino = compile_storyboard(
            prompt="What if the asteroid never hit the dinosaurs?",
            style="zach_3d",
            target_seconds=26,
            script_engine="builtin",
        )
        dino_bgs = [sc["background"] for sc in dino["scenes"]]
        self.assertIn("space", dino_bgs)
        self.assertIn("mountain", dino_bgs)
        self.assertIn("ocean", dino_bgs)

        from backend.server import AnimRenderReq
        req = AnimRenderReq(storyboard=sb, voice_rate="+14%")
        self.assertEqual(req.voice_rate, "+14%")

    def test_realistic_doc_unique_queries_and_motions(self) -> None:
        sb = compile_storyboard(
            prompt="What if the Mughals never invaded India?",
            style="realistic_doc",
            aspect="9:16",
            target_seconds=60,
            script_engine="builtin",
        )
        self.assertGreaterEqual(len(sb["scenes"]), 13)
        queries = [sc.get("image_query", "") for sc in sb["scenes"]]
        motions = [sc.get("motion", "") for sc in sb["scenes"]]
        self.assertTrue(all(q.strip() for q in queries))
        self.assertEqual(len(set(queries)), len(queries), msg="Every scene must have a unique image query")
        for i in range(1, len(motions)):
            self.assertNotEqual(motions[i], motions[i - 1])

        other = compile_storyboard(
            prompt="What if the asteroid never hit the dinosaurs?",
            style="realistic_doc",
            target_seconds=26,
            script_engine="builtin",
        )
        self.assertTrue(all(sc.get("image_query") for sc in other["scenes"]))

    def test_align_whisper_drops_short_mid_script_phantom(self) -> None:
        from backend.anim_renderer import align_whisper_words_to_script
        raw = [
            {"word": "Silicon", "start": 0.0, "end": 0.4},
            {"word": "Valley", "start": 0.4, "end": 0.8},
            {"word": "labs.", "start": 0.8, "end": 1.2},
            {"word": "maps,", "start": 1.2, "end": 1.36},
            {"word": "No", "start": 1.5, "end": 1.7},
            {"word": "Hollywood.", "start": 1.7, "end": 2.2},
        ]
        cleaned, _ = align_whisper_words_to_script(raw, ["Silicon", "Valley", "labs.", "No", "Hollywood."])
        self.assertEqual([w["word"] for w in cleaned], ["Silicon", "Valley", "labs.", "No", "Hollywood."])

    def test_usa_stickman_twelve_unique_physics_scenes(self) -> None:
        sb = compile_storyboard(
            prompt="What if the USA didn't exist?",
            style="rick_2d",
            aspect="9:16",
            target_seconds=48,
            script_engine="builtin",
        )
        self.assertEqual(sb["style"], "rick_2d")
        self.assertEqual(len(sb["scenes"]), 12)
        bgs = [s["background"] for s in sb["scenes"]]
        self.assertEqual(len(set(bgs)), 12)
        self.assertEqual(len(sb["scenes"][1]["characters"]), 3)

    def test_universal_physics_keywords_and_rate_limiter(self) -> None:
        import os
        from backend.server import _RATE_BUCKETS, _enforce_rate_limit
        sb = compile_storyboard(
            script="One domino knocks over the entire empire.\nNuclear fission triggers a blinding explosion.\nGlobal inflation tips the dollar currency scale.",
            style="rick_2d",
            script_engine="builtin",
        )
        self.assertEqual([s["background"] for s in sb["scenes"]], ["usa_soviet", "usa_nuke", "usa_dollar"])

        class _FakeClient:
            host = "198.51.100.42"

        class _FakeReq:
            headers = {}
            client = _FakeClient()

        old_rpm = os.environ.get("CREATORFORGE_RATE_LIMIT_RPM")
        try:
            _RATE_BUCKETS.clear()
            os.environ["CREATORFORGE_RATE_LIMIT_RPM"] = "2"
            _enforce_rate_limit(_FakeReq())
            _enforce_rate_limit(_FakeReq())
            with self.assertRaises(Exception) as ctx:
                _enforce_rate_limit(_FakeReq())
            self.assertEqual(getattr(ctx.exception, "status_code", None), 429)
        finally:
            _RATE_BUCKETS.clear()
            if old_rpm is None:
                os.environ.pop("CREATORFORGE_RATE_LIMIT_RPM", None)
            else:
                os.environ["CREATORFORGE_RATE_LIMIT_RPM"] = old_rpm

    def test_byok_private_key_engine_and_health_v2(self) -> None:
        from backend.byok_engine import extract_byok_from_headers, resolve_video_provider, test_provider_key
        from backend.server import app
        from fastapi.testclient import TestClient

        hdrs = {
            "X-Render-Mode": "byok",
            "X-Video-Provider": "auto",
            "X-Fal-Key": "test_fal_id:test_secret",
            "X-OpenAI-Key": "sk-test-123",
        }
        byok = extract_byok_from_headers(hdrs)
        self.assertEqual(byok["render_mode"], "byok")
        self.assertEqual(resolve_video_provider(byok), ("fal", "test_fal_id:test_secret"))

        empty = extract_byok_from_headers({"X-Render-Mode": "byok"})
        self.assertEqual(resolve_video_provider(empty), ("", ""))

        empty_check = test_provider_key("openai", "")
        self.assertFalse(empty_check["ok"])
        bad_prov = test_provider_key("unknown_vendor", "abc")
        self.assertFalse(bad_prov["ok"])

        client = TestClient(app)
        h = client.get("/api/health")
        self.assertEqual(h.status_code, 200)
        hd = h.json()
        self.assertTrue(hd["version"].startswith("2."))
        self.assertEqual(hd["mode"], "hybrid_local_byok")
        self.assertIn("fal", hd["byok_providers"])
        self.assertIn("runway", hd["byok_providers"])

        tk = client.post("/api/settings/test-key", json={"provider": "fal", "api_key": ""})
        self.assertEqual(tk.status_code, 200)
        self.assertFalse(tk.json()["ok"])

    def test_byok_cinema_stitch_end_to_end(self) -> None:
        import subprocess
        import tempfile
        from unittest.mock import patch
        from backend.byok_engine import render_byok_cinema_pipeline
        from backend.config import ANIMATIONS_DIR, find_ffmpeg

        with tempfile.TemporaryDirectory() as td:
            work = Path(td)
            vo = work / "vo.wav"
            subprocess.run(
                [find_ffmpeg(), "-y", "-v", "error", "-f", "lavfi", "-i", "sine=frequency=440:duration=2.4", "-ar", "48000", str(vo)],
                check=True,
            )

            def _fake_fal(prompt: str, key: str, model: str, aspect: str, out_mp4: Path, ref_data_uri: str | None = None) -> None:
                subprocess.run(
                    [find_ffmpeg(), "-y", "-v", "error", "-f", "lavfi", "-i", "color=c=#1d2336:s=540x960:d=1.2:r=24", "-c:v", "libx264", "-pix_fmt", "yuv420p", str(out_mp4)],
                    check=True,
                )

            scenes = [
                {"id": 1, "start": 0.0, "end": 1.2, "duration": 1.2, "narration": "Cinema scene one.", "camera": "wide", "emotion": "dramatic", "sfx": "whoosh"},
                {"id": 2, "start": 1.2, "end": 2.4, "duration": 1.2, "narration": "Cinema scene two.", "camera": "push", "emotion": "serious", "sfx": "impact"},
            ]
            words = [
                {"word": "Cinema", "start": 0.0, "end": 0.5},
                {"word": "scene", "start": 0.5, "end": 0.9},
                {"word": "one.", "start": 0.9, "end": 1.2},
                {"word": "two.", "start": 1.4, "end": 2.2},
            ]
            with patch("backend.byok_engine._generate_scene_fal_video", side_effect=_fake_fal):
                res = render_byok_cinema_pipeline(
                    "byok_stitch_test",
                    storyboard={"title": "BYOK Stitch Unit", "scenes": scenes},
                    scenes=scenes,
                    byok={
                        "render_mode": "byok",
                        "video_provider": "fal",
                        "fal_key": "mock:key",
                        "video_model": "fal-ai/kling-video/v1.6/standard/text-to-video",
                        "cinema_style": "dark_scifi",
                        "cinema_camera": "fpv_dive",
                        "cinema_transition": "fade",
                    },
                    vo_wav=vo,
                    words=words,
                    total_dur=2.4,
                    out_w=1080,
                    out_h=1920,
                    fps=24,
                    add_captions=True,
                    caption_preset="rick_center",
                    caption_overrides=None,
                    music_bed="warm",
                    work_dir=work,
                )
            try:
                self.assertEqual(res["width"], 1080)
                self.assertEqual(res["height"], 1920)
                self.assertTrue(res["has_audio"])
                self.assertEqual(res["quality"]["engine"], "byok_fal")
                self.assertEqual(res["quality"]["cinema_style"], "dark_scifi")
                self.assertEqual(res["quality"]["cinema_camera"], "fpv_dive")
                self.assertEqual(res["quality"]["transition"], "fade")
                self.assertTrue(Path(res["path"]).stat().st_size > 15000)
                # Confirm duration preserved across xfade crossfade overlap
                self.assertGreaterEqual(res["duration"], 2.2)
            finally:
                stem = Path(res["path"]).stem
                for f in ANIMATIONS_DIR.glob(f"{stem}*"):
                    f.unlink(missing_ok=True)

            from backend.byok_engine import build_cinema_prompt
            cp = build_cinema_prompt({"narration": "A drone drops through neon rain.", "ai_prompt": "Macro raindrops hitting neon glass"}, "Neon Test", cinema_style="dark_scifi", camera_motion="fpv_dive")
            self.assertIn("Macro raindrops", cp)
            self.assertIn("neo-noir", cp)

    def test_render_animation_job_forwards_byok(self) -> None:
        from unittest.mock import patch
        from backend.anim_renderer import render_animation_job

        with patch("backend.anim_renderer._execute_render_animation_job", return_value={"ok": True}) as m_exec:
            out = render_animation_job(
                "fwd_test",
                storyboard={"title": "Test", "scenes": [{"id": 1, "narration": "Hi", "duration": 2.0}]},
                byok={"render_mode": "byok", "fal_key": "k"},
            )
            self.assertEqual(out, {"ok": True})
            self.assertEqual(m_exec.call_args.kwargs.get("byok"), {"render_mode": "byok", "fal_key": "k"})

    def test_unique_cast_and_topic_accurate_fallback_and_48k_audio(self) -> None:
        from pathlib import Path
        sb_ocean = compile_storyboard(prompt="What if humans could breathe underwater?", style="rick_2d", script_engine="builtin")
        sb_btc = compile_storyboard(prompt="How does Bitcoin actually work?", style="rick_2d", script_engine="builtin")
        sb_ai = compile_storyboard(prompt="What if AI robots ran every city?", style="rick_2d", script_engine="builtin")

        ocean_txt = " ".join(s["narration"] for s in sb_ocean["scenes"]).lower()
        btc_txt = " ".join(s["narration"] for s in sb_btc["scenes"]).lower()
        self.assertNotIn("opposing pressure waves", ocean_txt)
        self.assertNotIn("opposing pressure waves", btc_txt)
        self.assertIn("ocean", [s["background"] for s in sb_ocean["scenes"]])
        self.assertIn("server_room", [s["background"] for s in sb_btc["scenes"]])

        c_ocean = sb_ocean["scenes"][0]["characters"][0]
        c_btc = sb_btc["scenes"][0]["characters"][0]
        c_ai = sb_ai["scenes"][0]["characters"][0]
        # Distinct topics must no longer recycle the exact same blue hoodie character
        self.assertEqual(len({(c_ocean["color"], c_ocean["wardrobe"], c_ocean["hair_style"]),
                              (c_btc["color"], c_btc["wardrobe"], c_btc["hair_style"]),
                              (c_ai["color"], c_ai["wardrobe"], c_ai["hair_style"])}), 3)

        # Ensure FFmpeg loudnorm is always followed by 48000 Hz resample so players never mute 96 kHz AAC
        anim_src = Path("backend/anim_renderer.py").read_text(encoding="utf-8")
        byok_src = Path("backend/byok_engine.py").read_text(encoding="utf-8")
        self.assertIn("loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000", anim_src)
        self.assertIn("loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000", byok_src)
        self.assertIn('"-ar", "48000"', anim_src)
        self.assertIn('"-ar", "48000"', byok_src)

    def test_india_country_routing_and_ai_free_retry(self) -> None:
        sb = compile_storyboard(prompt="what if india didn't exist", style="rick_2d", target_seconds=44, script_engine="builtin")
        bgs = [s["background"] for s in sb["scenes"]]
        txt = " ".join(s["narration"] for s in sb["scenes"]).lower()
        self.assertEqual(bgs, ["india_map_vanish", "india_zero_math", "india_taj_vanish", "india_spice_ships", "india_isro_moon", "india_tech_health", "india_himalaya", "india_globe_impact"])
        self.assertNotIn("pushes past normal limits", txt)
        self.assertNotIn("looks completely ordinary", txt)
        self.assertIn("isro", txt)
        self.assertIn("taj mahal", txt)

    def test_auto_context_router_picks_real_visuals_for_india_and_48k_doc(self) -> None:
        from pathlib import Path
        sb_india = compile_storyboard(prompt="What if India didn't exist?", style="auto", target_seconds=44, script_engine="builtin")
        self.assertEqual(sb_india["style"], "realistic_doc")
        self.assertEqual(len(sb_india["scenes"]), 8)
        self.assertTrue(all(bool(s.get("image_query")) for s in sb_india["scenes"]))
        self.assertTrue(sb_india.get("auto_reason"))

        sb_doc = compile_storyboard(prompt="What if Japan didn't exist?", style="auto", target_seconds=35, script_engine="builtin")
        self.assertEqual(sb_doc["style"], "realistic_doc")
        self.assertTrue(sb_doc.get("auto_reason"))
        self.assertTrue(all(bool(s.get("image_query")) for s in sb_doc["scenes"]))

        sb_stick = compile_storyboard(prompt="How a broke bartender used a midnight ATM glitch", style="auto", script_engine="builtin")
        self.assertEqual(sb_stick["style"], "rick_2d")

        doc_src = Path("backend/realistic_renderer.py").read_text(encoding="utf-8")
        self.assertIn("loudnorm=I=-16:TP=-1.5:LRA=7,aresample=48000", doc_src)
        self.assertIn('"-ar", "48000"', doc_src)

    def test_roman_empire_never_leaks_mughal_queries(self) -> None:
        sb_rome = compile_storyboard(prompt="What if the Roman Empire never fell?", style="auto", target_seconds=36, script_engine="builtin")
        self.assertEqual(sb_rome["style"], "realistic_doc")
        all_q = " ".join(str(s.get("image_query") or "") for s in sb_rome["scenes"]).lower()
        all_n = " ".join(str(s.get("narration") or "") for s in sb_rome["scenes"]).lower()
        self.assertNotIn("delhi", all_q)
        self.assertNotIn("sanskrit", all_q)
        self.assertNotIn("devanagari", all_q)
        self.assertIn("colosseum", all_q)
        self.assertIn("aqueduct", all_q)
        self.assertNotIn("trade offices", all_n)
        self.assertIn("pantheon", all_n)
        self.assertIn("constantinople", all_n)

        sb_jp = compile_storyboard(prompt="What if Japan didn't exist?", style="auto", target_seconds=36, script_engine="builtin")
        jp_n = " ".join(str(s.get("narration") or "") for s in sb_jp["scenes"]).lower()
        self.assertIn("samurai", jp_n)
        self.assertIn("kyoto", jp_n)
        self.assertNotIn("trade offices", jp_n)

    def test_kinetic_space_facts_and_atm_bartender_routing(self) -> None:
        sb_kin = compile_storyboard(prompt="Top 5 surprising facts about space and planets", style="kinetic", target_seconds=28, script_engine="builtin")
        kin_n = " ".join(str(s.get("narration") or "") for s in sb_kin["scenes"]).lower()
        self.assertIn("venus", kin_n)
        self.assertIn("jupiter", kin_n)
        self.assertNotIn("coffee mugs", kin_n)
        self.assertNotIn("0.0 m/s", " ".join(str(s.get("callout") or "") for s in sb_kin["scenes"]).lower())

        sb_atm = compile_storyboard(prompt="How a broke bartender used a midnight ATM glitch to steal 1.6 million dollars", style="rick_2d", target_seconds=28, script_engine="builtin")
        atm_n = " ".join(str(s.get("narration") or "") for s in sb_atm["scenes"]).lower()
        self.assertIn("bartender", atm_n)
        self.assertIn("1.6 million", atm_n)

    def test_depth_parallax_map_and_warp(self) -> None:
        import numpy as np
        from backend.depth_parallax import estimate_depth_map, make_base_grid, render_parallax_frame
        img = np.zeros((320, 180, 3), dtype=np.uint8)
        img[80:280, 40:140] = (180, 190, 210)
        dm = estimate_depth_map(img)
        if dm is not None:
            self.assertEqual(dm.shape, (320, 180))
            self.assertEqual(dm.dtype, np.float32)
            self.assertGreaterEqual(float(dm.min()), 0.0)
            self.assertLessEqual(float(dm.max()), 1.0)
            grid = make_base_grid(144, 256)
            out = render_parallax_frame(img, dm, grid, 144, 256, 0.5, "pan_right", t_global=1.2)
            self.assertEqual(out.shape, (256, 144, 3))

    def test_v21_security_and_4x5_and_vo_sync_forwarding(self) -> None:
        from unittest.mock import patch
        from backend.config import UPLOADS_DIR
        from backend.media_tools import _aspect_dims
        from backend.server import _resolve_media_url
        from fastapi import HTTPException

        # 1. Arbitrary server path rejected (strict FOLDER_MAP containment)
        with self.assertRaises(HTTPException) as ctx:
            _resolve_media_url(str(Path(__file__).resolve()))
        self.assertEqual(ctx.exception.status_code, 404)

        # 2. 4:5 Instagram portrait dimensions supported natively
        self.assertEqual(_aspect_dims("4:5"), (1080, 1350))

        # 3. Health reports v2.x
        client = TestClient(app)
        self.assertTrue(client.get("/api/health").json()["version"].startswith("2."))

        # 4. Captions render with voiceover forwards sync_offset & enhance_audio
        v_tmp = UPLOADS_DIR / "_test_vo_v21.mp4"
        a_tmp = UPLOADS_DIR / "_test_vo_v21.wav"
        try:
            v_tmp.write_bytes(b"v")
            a_tmp.write_bytes(b"a")
            with patch("backend.server._run_with_workspace") as mk_run:
                res = client.post("/api/captions/render", json={
                    "media_url": "/media/uploads/_test_vo_v21.mp4",
                    "voiceover_url": "/media/uploads/_test_vo_v21.wav",
                    "sync_offset": 0.35,
                    "enhance_audio": False,
                })
                self.assertEqual(res.status_code, 200)
                kw = mk_run.call_args.kwargs
                self.assertAlmostEqual(kw["sync_offset"], 0.35, places=2)
                self.assertFalse(kw["enhance_audio"])
        finally:
            v_tmp.unlink(missing_ok=True)
            a_tmp.unlink(missing_ok=True)

    def test_vikings_realistic_doc_unique_primary_queries(self) -> None:
        sb = compile_storyboard(prompt="What if the Vikings settled North America?", style="auto", target_seconds=35, script_engine="builtin")
        self.assertEqual(sb["style"], "realistic_doc")
        primaries = [str(s.get("image_query") or "").split("|")[0].strip().lower() for s in sb["scenes"]]
        self.assertGreaterEqual(len(primaries), 5)
        self.assertEqual(len(primaries), len(set(primaries)), msg=f"Duplicate scene image queries: {primaries}")

    def test_upfront_render_validation_returns_400(self) -> None:
        from backend.config import UPLOADS_DIR
        client = TestClient(app)
        # Empty storyboard rejected immediately with 400
        r1 = client.post("/api/anim/render", json={"storyboard": {"title": "empty", "scenes": []}})
        self.assertEqual(r1.status_code, 400)
        # Inverted clip trim range rejected immediately with 400
        tmp = UPLOADS_DIR / "_test_bad_trim.mp4"
        try:
            tmp.write_bytes(b"mock")
            r2 = client.post("/api/clipper/render", json={"media_url": "/media/uploads/_test_bad_trim.mp4", "start": 10.0, "end": 5.0})
            self.assertEqual(r2.status_code, 400)
        finally:
            tmp.unlink(missing_ok=True)

    def test_ass_captions_scale_properly_for_540x960_and_wrap(self) -> None:
        with tempfile.TemporaryDirectory() as td:
            p_ass = generate_ass_captions(
                [{"word": "CreatorForge", "start": 0.0, "end": 0.6}, {"word": "Sync", "start": 0.6, "end": 1.0}],
                1.2,
                Path(td) / "small.ass",
                preset_id="volt_cinema",
                play_res_x=540,
                play_res_y=960,
            )
            txt = p_ass.read_text(encoding="utf-8")
            self.assertIn("WrapStyle: 0", txt)
            # 74 * (540/1080) = 37px (NOT unscaled 74px!)
            self.assertIn(",37,", txt)

    def test_v22_cinema_hub_models_lenses_i2v_and_keyword_fixes(self) -> None:
        from backend.byok_engine import _resolve_fal_endpoint, build_cinema_prompt

        client = TestClient(app)
        hd = client.get("/api/health").json()
        self.assertTrue(hd["version"].startswith("2."))
        model_ids = {m["id"] for m in hd["cinema_models"]}
        self.assertTrue({"fal_wan_30", "fal_hailuo_h3", "fal_kling_25_turbo", "fal_kling_v3_pro", "fal_veo_31"}.issubset(model_ids))
        self.assertIn("anamorphic_35mm", hd["cinema_lenses"])
        self.assertIn("snorricam", hd["cinema_cameras"])

        # T2V vs I2V endpoint routing
        self.assertEqual(_resolve_fal_endpoint("fal_kling_v3_pro", False), "fal-ai/kling-video/v3/pro/text-to-video")
        self.assertEqual(_resolve_fal_endpoint("fal_kling_v3_pro", True), "fal-ai/kling-video/v3/pro/image-to-video")
        self.assertEqual(_resolve_fal_endpoint("fal_wan_30", True), "alibaba/wan-3.0/reference-to-video")
        self.assertEqual(_resolve_fal_endpoint("fal_veo_31", True), "fal-ai/veo3.1/image-to-video")

        # Prompt includes virtual lens + Snorricam motion
        p = build_cinema_prompt(
            {"narration": "She sprints through neon rain", "characters": [{"emotion": "determined"}]},
            "Runner",
            cinema_style="dark_scifi",
            camera_motion="snorricam",
            cinema_lens="anamorphic_35mm",
        )
        self.assertIn("Panavision 35mm anamorphic", p)
        self.assertIn("snorricam", p.lower())
        self.assertIn("determined", p)

        # Reference image upload allowed & returns is_image=True
        tiny_png = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\xcf\xc0\x00\x00\x03\x01\x01\x00\x18\xdd\x8d\xb0\x00\x00\x00\x00IEND\xaeB`\x82"
        up = client.post("/api/clipper/upload", files={"file": ("ref_hero.png", tiny_png, "image/png")})
        self.assertEqual(up.status_code, 200)
        self.assertTrue(up.json()["is_image"])
        from backend.config import UPLOADS_DIR
        (UPLOADS_DIR / up.json()["filename"]).unlink(missing_ok=True)
        (UPLOADS_DIR / up.json()["filename"]).with_suffix(".meta.json").unlink(missing_ok=True)

        # Story compiler keyword bug fixes (no cash_stack on "million Earths", no rain_thermal on Moon!)
        sb_sp = compile_storyboard(prompt="Top 5 surprising facts about space and planets", style="kinetic", target_seconds=28, script_engine="builtin")
        all_props = {pr for s in sb_sp["scenes"] for pr in (s.get("props") or [])}
        self.assertNotIn("cash_stack", all_props)
        all_bgs = {s.get("background") for s in sb_sp["scenes"]}
        self.assertNotIn("rain_thermal", all_bgs)
        callouts = [str(s.get("callout") or "") for s in sb_sp["scenes"]]
        self.assertTrue(any("1,300" in c for c in callouts), msg=f"Missing 1,300x callout in {callouts}")

    def test_fal_model_payloads_and_video_url_extraction(self) -> None:
        from backend.byok_engine import _build_fal_payload, _extract_fal_video_url

        p_veo = _build_fal_payload("fal-ai/veo3.1", "epic ocean", "9:16")
        self.assertEqual(p_veo["duration"], "6s")
        self.assertEqual(p_veo["resolution"], "1080p")

        p_kling = _build_fal_payload("fal-ai/kling-video/v3/pro/image-to-video", "hero sprint", "9:16", ref_data_uri="data:image/png;base64,AAA")
        self.assertEqual(p_kling["duration"], "5")
        self.assertIn("negative_prompt", p_kling)
        self.assertEqual(p_kling["image_url"], "data:image/png;base64,AAA")

        p_wan = _build_fal_payload("alibaba/wan-3.0/reference-to-video", "city flyover", "16:9", ref_data_uri="data:image/png;base64,BBB")
        self.assertEqual(p_wan["reference_image_urls"], ["data:image/png;base64,BBB"])
        self.assertNotIn("duration", p_wan)

        p_hl = _build_fal_payload("minimax/h3-max/text-to-video", "rainy street", "9:16")
        self.assertTrue(p_hl["prompt_optimizer"])
        self.assertNotIn("duration", p_hl)

        self.assertEqual(_extract_fal_video_url({"video": {"url": "https://a.mp4"}}), "https://a.mp4")
        self.assertEqual(_extract_fal_video_url({"videos": [{"url": "https://b.mp4"}]}), "https://b.mp4")
        self.assertEqual(_extract_fal_video_url({"output": {"url": "https://c.mp4"}}), "https://c.mp4")
        self.assertIsNone(_extract_fal_video_url({"status": "ok"}))

        # Verify Runway & Replicate catalog IDs translate cleanly to real API model strings!
        from backend.byok_engine import _resolve_provider_model
        self.assertEqual(_resolve_provider_model("runway", "runway_gen4_turbo"), "gen4_turbo")
        self.assertEqual(_resolve_provider_model("replicate", "replicate_minimax"), "minimax/video-01")
        self.assertEqual(_resolve_provider_model("runway", ""), "gen4_turbo")

    def test_v3_motion_engine_assets_sfx_and_broll(self) -> None:
        from backend.config import SFX_DIR, STATIC_DIR
        from backend.motion_v3_renderer import _build_event_sfx_list

        self.assertTrue((STATIC_DIR / "motion_render.html").exists())
        self.assertTrue((STATIC_DIR / "js" / "engine_motion_v3.js").exists())
        for name in ("cf_bass_drop.wav", "cf_whoosh.wav", "cf_shutter.wav", "cf_stamp.wav", "cf_marker.wav", "cf_tick.wav", "cf_ding.wav", "cf_riser.wav"):
            self.assertTrue((SFX_DIR / name).exists(), msg=f"Missing V3 SFX: {name}")

        scenes = [
            {"id": 1, "start": 0.0, "end": 4.0, "v3_template": "hook_slam"},
            {"id": 2, "start": 4.0, "end": 8.0, "v3_template": "doc_collage"},
            {"id": 3, "start": 8.0, "end": 12.0, "v3_template": "dossier_highlight"},
            {"id": 4, "start": 12.0, "end": 16.0, "v3_template": "big_stat_counter"},
        ]
        ev = _build_event_sfx_list(scenes, 16.0)
        names = {p.name for p, _, _ in ev}
        self.assertIn("cf_bass_drop.wav", names)
        self.assertIn("cf_whoosh.wav", names)
        self.assertIn("cf_stamp.wav", names)
        self.assertIn("cf_tick.wav", names)
        self.assertLessEqual(len(ev), 28)

    def test_v4_photo_quality_gate_music_beds_and_new_templates(self) -> None:
        import cv2
        import numpy as np
        from backend.config import MUSIC_DIR, SFX_DIR
        from backend.motion_v3_renderer import _build_event_sfx_list
        from backend.realistic_renderer import is_photo_quality_ok

        # 1. Health reports v2.5.0 & motion_v6
        client = TestClient(app)
        hd = client.get("/api/health").json()
        self.assertEqual(hd["version"], "2.5.0")
        self.assertEqual(hd["engine"], "motion_v6")
        self.assertIn("cyber", hd["music_beds"])

        # 2. Studio music beds & new Foley SFX exist and are non-trivial
        for bed in ("cf_bed_tense.ogg", "cf_bed_warm.ogg", "cf_bed_cyber.ogg"):
            p = MUSIC_DIR / bed
            self.assertTrue(p.exists() and p.stat().st_size > 30_000, msg=f"Bad music bed: {bed}")
        for sfx in ("cf_paper_flip.wav", "cf_typewriter.wav", "cf_glitch.wav", "cf_pop_ui.wav"):
            self.assertTrue((SFX_DIR / sfx).exists(), msg=f"Missing V4 SFX: {sfx}")

        # 3. CV2 photo quality gate catches blank, black, tiny & keeps rich textured photos
        with tempfile.TemporaryDirectory() as td:
            td_p = Path(td)
            p_black = td_p / "black.jpg"
            cv2.imwrite(str(p_black), np.zeros((600, 600, 3), dtype=np.uint8))
            self.assertFalse(is_photo_quality_ok(p_black))

            p_white = td_p / "white.jpg"
            cv2.imwrite(str(p_white), np.full((600, 600, 3), 255, dtype=np.uint8))
            self.assertFalse(is_photo_quality_ok(p_white))

            p_tiny = td_p / "tiny.jpg"
            cv2.imwrite(str(p_tiny), np.random.randint(0, 255, (120, 120, 3), dtype=np.uint8))
            self.assertFalse(is_photo_quality_ok(p_tiny))

            p_good = td_p / "good.jpg"
            rng = np.random.default_rng(7)
            good_img = np.zeros((640, 640, 3), dtype=np.uint8)
            for y in range(0, 640, 16):
                good_img[y:y+16, :, :] = rng.integers(30, 220, (1, 640, 3), dtype=np.uint8)
            cv2.imwrite(str(p_good), good_img, [cv2.IMWRITE_JPEG_QUALITY, 92])
            self.assertTrue(is_photo_quality_ok(p_good))

        # 4. New V4 templates emit their dedicated Foley SFX cues
        scenes = [
            {"id": 1, "start": 0.0, "end": 4.0, "v3_template": "quote_cinematic"},
            {"id": 2, "start": 4.0, "end": 8.0, "v3_template": "chapter_flip"},
            {"id": 3, "start": 8.0, "end": 12.0, "v3_template": "checklist_reveal"},
        ]
        ev_names = {p.name for p, _, _ in _build_event_sfx_list(scenes, 12.0)}
        self.assertIn("cf_typewriter.wav", ev_names)
        self.assertIn("cf_glitch.wav", ev_names)
        self.assertIn("cf_pop_ui.wav", ev_names)

        # 5. Perceptual dHash deduplication catches identical/resized photos
        from backend.motion_v3_renderer import _image_dhash, _is_near_duplicate
        with tempfile.TemporaryDirectory() as td:
            td_p = Path(td)
            arr = np.tile(np.arange(0, 256, dtype=np.uint8)[None, :], (256, 1))
            arr = np.stack([arr, arr, arr], axis=2)
            a_p = td_p / "a.jpg"
            b_p = td_p / "b.jpg"
            c_p = td_p / "c.jpg"
            cv2.imwrite(str(a_p), arr, [cv2.IMWRITE_JPEG_QUALITY, 95])
            cv2.imwrite(str(b_p), cv2.resize(arr, (180, 180)), [cv2.IMWRITE_JPEG_QUALITY, 70])
            cv2.imwrite(str(c_p), np.fliplr(arr), [cv2.IMWRITE_JPEG_QUALITY, 90])
            ha, hb, hc = _image_dhash(a_p), _image_dhash(b_p), _image_dhash(c_p)
            self.assertTrue(_is_near_duplicate(ha, hb))
            self.assertFalse(_is_near_duplicate(ha, hc))

    def test_v51_story_compiler_topics_section_tags_and_whisper_release(self) -> None:
        from backend.media_tools import release_whisper_model

        # 1. Japan tech superpower does NOT route to "What if Japan never existed"
        sb_jp = compile_storyboard(prompt="How did Japan become a tech superpower?", style="auto", target_seconds=28, script_engine="builtin")
        self.assertNotIn("never existed", sb_jp["scenes"][0]["narration"].lower())
        self.assertTrue(all(s.get("section_tag") for s in sb_jp["scenes"]))

        # 2. History of Bitcoin routes to Bitcoin (NOT royal empires!)
        sb_btc = compile_storyboard(prompt="History of Bitcoin in 30 seconds", style="auto", target_seconds=28, script_engine="builtin")
        btc_txt = " ".join(s["narration"].lower() for s in sb_btc["scenes"])
        self.assertIn("satoshi", btc_txt)
        self.assertNotIn("royal capitals", btc_txt)
        self.assertIn("bitcoin", sb_btc["scenes"][0]["image_query"].lower())

        # 3. Kinetic human brain facts uses real science facts (NOT bakery template!)
        sb_br = compile_storyboard(prompt="Top 5 surprising facts about the human brain", style="kinetic", target_seconds=28, script_engine="builtin")
        br_txt = " ".join(s["narration"].lower() for s in sb_br["scenes"])
        self.assertIn("neuron", br_txt)
        self.assertNotIn("bakery", br_txt)

        # 4. Volcano query anchors to real volcano terms
        sb_vol = compile_storyboard(prompt="How volcanoes actually erupt", style="auto", target_seconds=28, script_engine="builtin")
        self.assertIn("volcano", sb_vol["scenes"][0]["image_query"].lower())

        # 5. Low-memory Whisper release is safe & callable
        release_whisper_model()

    def test_v6_fonts_templates_sfx_priority_and_optimizer_aspect(self) -> None:
        from backend.config import STATIC_DIR, find_ffmpeg
        from backend.motion_v3_renderer import _build_event_sfx_list
        from backend.optimizer import audit_rendered_video

        # 1. Bundled cross-platform OFL broadcast fonts exist & are valid TTFs
        fonts_dir = STATIC_DIR / "fonts"
        for fn in ("Anton-Regular.ttf", "PlayfairDisplay.ttf", "JetBrainsMono.ttf"):
            p = fonts_dir / fn
            self.assertTrue(p.exists() and p.stat().st_size > 100_000, msg=f"Missing/corrupt font: {fn}")
        html = (STATIC_DIR / "motion_render.html").read_text(encoding="utf-8")
        self.assertIn("CFDisplay", html)
        self.assertIn("CFSerif", html)
        self.assertIn("CFMono", html)

        # 2. V6 engine exposes both new templates (news_headline_card & node_network) + currency_growth
        js = (STATIC_DIR / "js" / "engine_motion_v3.js").read_text(encoding="utf-8")
        self.assertIn("renderNewsHeadlineCard", js)
        self.assertIn("renderNodeNetwork", js)
        self.assertIn("isCurrency", js)
        self.assertIn("document.fonts.ready", js)
        self.assertIn("isBareYear", js)
        self.assertIn("fadeBlackOp", js)

        # 3. Priority SFX capping preserves hook bass drop, finale hit & new template Foley cues on 10-scene video
        scenes = [
            {"id": 1, "start": 0.0, "end": 4.0, "v3_template": "hook_slam"},
            {"id": 2, "start": 4.0, "end": 8.0, "v3_template": "doc_collage"},
            {"id": 3, "start": 8.0, "end": 12.0, "v3_template": "news_headline_card"},
            {"id": 4, "start": 12.0, "end": 16.0, "v3_template": "node_network"},
            {"id": 5, "start": 16.0, "end": 20.0, "v3_template": "big_stat_counter"},
            {"id": 6, "start": 20.0, "end": 24.0, "v3_template": "chapter_flip"},
            {"id": 7, "start": 24.0, "end": 28.0, "v3_template": "split_compare"},
            {"id": 8, "start": 28.0, "end": 32.0, "v3_template": "quote_cinematic"},
            {"id": 9, "start": 32.0, "end": 36.0, "v3_template": "checklist_reveal"},
            {"id": 10, "start": 36.0, "end": 40.0, "v3_template": "finale_punch"},
        ]
        evs = _build_event_sfx_list(scenes, 40.0)
        self.assertLessEqual(len(evs), 28)
        ev_names = {p.name for p, _, _ in evs}
        self.assertIn("cf_bass_drop.wav", ev_names)
        self.assertIn("cf_whoosh.wav", ev_names)
        self.assertIn("cf_typewriter.wav", ev_names)
        self.assertIn("cf_pop_ui.wav", ev_names)
        # Ensure finale bass drop at t~36.04s survived the 28-event cap!
        self.assertTrue(any(p.name == "cf_bass_drop.wav" and t > 35.0 for p, t, _ in evs))
        # Ensure chronological ordering is maintained after priority pruning
        times = [t for _, t, _ in evs]
        self.assertEqual(times, sorted(times))

        # 4. Landscape 16:9 audit_rendered_video works cleanly without vertical squash mismatch
        import subprocess
        with tempfile.TemporaryDirectory() as td:
            mp4 = Path(td) / "land_test.mp4"
            subprocess.run(
                [
                    find_ffmpeg(), "-y", "-v", "error",
                    "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=12:duration=2",
                    "-f", "lavfi", "-i", "sine=frequency=440:duration=2",
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", str(mp4),
                ],
                check=True,
                timeout=30,
            )
            audit = audit_rendered_video(mp4, storyboard={"aspect": "16:9", "fps": 12, "scenes": [{"start": 0, "end": 2}]})
            self.assertIn("score", audit)
            self.assertGreaterEqual(audit["score"], 40)

    def test_v62_captions_anton_emphasis_srt_nonoverlap_and_clipper_boundaries(self) -> None:
        from backend.media_tools import find_best_clips, generate_ass_captions, generate_srt_file

        # 1. ASS captions map Impact/Arial Black -> bundled Anton, scale glow border, & emphasize numbers/$
        words = [
            {"word": "Why", "start": 0.0, "end": 0.3},
            {"word": "Bitcoin", "start": 0.3, "end": 0.7},
            {"word": "hit", "start": 0.7, "end": 0.9},
            {"word": "$100,000!", "start": 0.85, "end": 1.4},
            {"word": "fast", "start": 1.4, "end": 1.8},
        ]
        with tempfile.TemporaryDirectory() as td:
            ass_p = Path(td) / "cap.ass"
            generate_ass_captions(words, 2.0, ass_p, preset_id="hormozi", play_res_x=540, play_res_y=960)
            txt = ass_p.read_text(encoding="utf-8")
            self.assertIn("Anton", txt)
            self.assertIn(r"\fscx126\fscy126", txt)  # emphasis scale boost on $100,000!

            ass_g = Path(td) / "glow.ass"
            generate_ass_captions(words, 2.0, ass_g, preset_id="hormozi", play_res_x=540, play_res_y=960, overrides={"anim_style": "glow"})
            g_txt = ass_g.read_text(encoding="utf-8")
            self.assertIn(r"\bord5\blur2.2", g_txt)  # scaled outline_px (3) + 2, NOT raw bloated 9!

            # 2. SRT exporter guarantees zero overlapping timestamps
            srt_p = Path(td) / "sub.srt"
            generate_srt_file(words, srt_p)
            srt = srt_p.read_text(encoding="utf-8")
            self.assertIn("-->", srt)
            import re
            cues = re.findall(r"(\d\d:\d\d:\d\d,\d\d\d) --> (\d\d:\d\d:\d\d,\d\d\d)", srt)
            def _to_s(ts: str) -> float:
                h, m, rest = ts.split(":")
                s, ms = rest.split(",")
                return int(h) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000.0
            for idx in range(len(cues) - 1):
                self.assertLessEqual(_to_s(cues[idx][1]), _to_s(cues[idx + 1][0]))

        # 3. Clipper highlight finder rewards clean hooks & endings over mid-sentence continuations
        tr = {
            "duration": 70.0,
            "audio_rms": [0.5] * 70,
            "segments": [
                {"start": 0.0, "end": 22.0, "text": "and so then we kind of kept doing that same thing over there"},
                {"start": 25.0, "end": 48.0, "text": "Why do 99% of startups fail in year one? Here is the brutal truth."},
                {"start": 50.0, "end": 70.0, "text": "but anyway yeah that wraps up the part"},
            ],
        }
        clips = find_best_clips(tr, target_min=18.0, target_max=30.0, top_k=3)
        self.assertTrue(clips)
        best = max(clips, key=lambda c: c["score"])
        self.assertAlmostEqual(best["start"], 24.85, delta=0.5)
        self.assertIn("Clean hook", best["reason"])

    def test_v63_jumpcut_smooth_fades_and_vosync_fontsdir(self) -> None:
        import inspect
        from backend import media_tools

        jc_src = inspect.getsource(media_tools.remove_silences_jumpcut_job)
        self.assertIn("afade=t=in:st=0:d=0.012", jc_src)
        self.assertIn("alimiter=limit=0.95", jc_src)
        self.assertIn("save_media_sidecar", jc_src)

        vo_src = inspect.getsource(media_tools.sync_video_voiceover_job)
        self.assertIn("fontsdir=", vo_src)
        self.assertIn('"-ar", "48000", "-ac", "2"', vo_src)

        # End-to-end jump-cut test on synthetic video with 1s dead pause in the middle
        import subprocess
        from backend.config import find_ffmpeg
        with tempfile.TemporaryDirectory() as td:
            src = Path(td) / "pause_demo.mp4"
            subprocess.run(
                [
                    find_ffmpeg(), "-y", "-v", "error",
                    "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=12:duration=3.5",
                    "-f", "lavfi", "-i", "aevalsrc='if(between(t,1.2,2.4),0,0.4*sin(2*PI*440*t))':s=48000:d=3.5",
                    "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-ar", "48000", "-ac", "2", str(src),
                ],
                check=True,
                timeout=30,
            )
            res = media_tools.remove_silences_jumpcut_job("v63jc", source_path=src, noise_db=-35, min_silence=0.5, pad_sec=0.08)
            self.assertGreaterEqual(res["cuts_count"], 1)
            self.assertGreater(res["removed_seconds"], 0.6)
            self.assertIn("quality", res)
            out_p = Path(res["path"])
            out_p.with_suffix(".meta.json").unlink(missing_ok=True)
            out_p.unlink(missing_ok=True)

    def test_v65_plural_blackholes_supervolcano_roman_concrete_internet_and_kinetic_queries(self) -> None:
        import cv2
        import numpy as np
        from backend.realistic_renderer import is_photo_quality_ok

        # 1. Plural "black holes" hits real astrophysics script (NOT generic "zooming out"!)
        sb_bh = compile_storyboard(prompt="How black holes warp time and swallow light", style="auto", target_seconds=24, script_engine="builtin")
        bh_txt = " ".join(s["narration"].lower() for s in sb_bh["scenes"])
        self.assertIn("event horizon", bh_txt)
        self.assertNotIn("start by zooming out", bh_txt)

        # 2. "supervolcanoes" hits real volcano script (NOT gravity/orbit!)
        sb_sv = compile_storyboard(prompt="How supervolcanoes erupt and cool the entire planet", style="auto", target_seconds=24, script_engine="builtin")
        sv_txt = " ".join(s["narration"].lower() for s in sb_sv["scenes"])
        self.assertIn("magma", sv_txt)
        self.assertNotIn("living room floor", sv_txt)

        # 3. "Rome's concrete" hits engineering/Pantheon script (NOT "never collapsed in 476 AD"!)
        sb_rc = compile_storyboard(prompt="Why Rome's concrete still survives 2000 years later", style="auto", target_seconds=24, script_engine="builtin")
        rc_txt = " ".join(s["narration"].lower() for s in sb_rc["scenes"])
        self.assertIn("pozzolana", rc_txt)
        self.assertNotIn("476 ad", rc_txt)

        # 4. "internet under the ocean" hits submarine cable script (NOT generic AI prompt!)
        sb_in = compile_storyboard(prompt="How the internet travels under the ocean in milliseconds", style="auto", target_seconds=24, script_engine="builtin")
        in_txt = " ".join(s["narration"].lower() for s in sb_in["scenes"])
        self.assertIn("submarine fiber-optic", in_txt)
        self.assertNotIn("neural matrices", in_txt)

        # 5. Kinetic brain facts populates real image_query on every scene (no more None!)
        sb_br = compile_storyboard(prompt="Top 5 mind-blowing facts about the human brain", style="kinetic", target_seconds=24, script_engine="builtin")
        self.assertTrue(all(bool(s.get("image_query")) for s in sb_br["scenes"]))
        self.assertIn("brain", sb_br["scenes"][0]["image_query"].lower())

        # 6. Photo quality gate rejects flat white flowchart/UI diagrams
        with tempfile.TemporaryDirectory() as td:
            p_diag = Path(td) / "diagram.jpg"
            canvas = np.full((640, 640, 3), 252, dtype=np.uint8)
            for y in range(80, 560, 120):
                cv2.rectangle(canvas, (100, y), (540, y + 60), (40, 40, 40), 3)
                cv2.putText(canvas, "BOX", (260, y + 40), cv2.FONT_HERSHEY_SIMPLEX, 1.0, (40, 40, 40), 2)
            cv2.imwrite(str(p_diag), canvas, [cv2.IMWRITE_JPEG_QUALITY, 92])
            self.assertFalse(is_photo_quality_ok(p_diag))


if __name__ == "__main__":
    unittest.main()
