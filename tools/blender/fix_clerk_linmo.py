"""
Slice 1 Blender 4.3.2 Repair & Animation Script for public/models/char_clerk_linmo.glb.

1. Removes the isolated 96-vertex (108-face) protruding chest/neck box component
   from material 0 ("Outerwear and footwear") without disturbing the teal vest,
   zipper, collar, name badge, or any skin/hair/eye meshes.
2. Re-authors natural relaxed `idle` (no stiff diagonal A-pose), adds expressive
   conversational `talk` clip for the opening Store Manager handover, and tucks
   upper/lower arms closer to the torso in `walk`, `carry_walk`, `reach_counter`,
   and `turn_leave` while preserving all 7 PBR materials, 15 WebP images, and 20
   armature/socket nodes (including BasketGripSocket_R and BasketMount_R).
"""

import os
from collections import defaultdict, deque
import bpy
import bmesh
from mathutils import Euler, Quaternion, Vector

MODEL_PATH = r"C:\Users\bryan\Documents\WebGames\the-new-world-mart\public\models\char_clerk_linmo.glb"


def aim_bone_dir(arm, pb, desired_dir_arm, twist_rad=0.0):
    bone = pb.bone
    parent_mat = pb.parent.matrix.to_3x3() if pb.parent else arm.matrix_world.to_3x3()
    rest_rel = (
        bone.parent.matrix_local.to_3x3().inverted() @ bone.matrix_local.to_3x3()
        if bone.parent
        else bone.matrix_local.to_3x3()
    )
    rest_arm = parent_mat @ rest_rel
    cur_y = rest_arm @ Vector((0, 1, 0))
    target_y = Vector(desired_dir_arm).normalized()
    q_world_delta = cur_y.rotation_difference(target_y)
    m_basis = rest_arm.inverted() @ q_world_delta.to_matrix() @ rest_arm
    q_basis = m_basis.to_quaternion()
    if abs(twist_rad) > 1e-6:
        q_basis = q_basis @ Quaternion(Vector((0, 1, 0)), twist_rad)
    pb.rotation_mode = "QUATERNION"
    pb.rotation_quaternion = q_basis


def reset_all_pose(arm):
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = Quaternion((1, 0, 0, 0))
        pb.location = Vector((0, 0, 0))


def compute_pose_snapshot(arm, rot_eulers, arm_aims, hips_loc=(0.0, 0.0, 0.0)):
    """Evaluate pose cleanly with action=None so fcurves never overwrite unkeyed edits."""
    prev_act = arm.animation_data.action
    arm.animation_data.action = None
    reset_all_pose(arm)
    arm.pose.bones["Hips"].location = Vector(hips_loc)
    for bname, eul in rot_eulers.items():
        pb = arm.pose.bones.get(bname)
        if pb:
            pb.rotation_quaternion = Euler(eul, "XYZ").to_quaternion()
    bpy.context.view_layer.update()
    for bname in ("UpperArm_L", "UpperArm_R"):
        if bname in arm_aims:
            d, tw = arm_aims[bname]
            aim_bone_dir(arm, arm.pose.bones[bname], d, tw)
    bpy.context.view_layer.update()
    for bname in ("LowerArm_L", "LowerArm_R"):
        if bname in arm_aims:
            d, tw = arm_aims[bname]
            aim_bone_dir(arm, arm.pose.bones[bname], d, tw)
    bpy.context.view_layer.update()
    snap = {
        pb.name: (pb.rotation_quaternion.copy(), pb.location.copy())
        for pb in arm.pose.bones
    }
    arm.animation_data.action = prev_act
    return snap


def key_snapshot(arm, action, frame, snap, prev_quats):
    bpy.context.scene.frame_set(frame)
    arm.animation_data.action = action
    for pb in arm.pose.bones:
        q, loc = snap[pb.name]
        if pb.name in prev_quats and q.dot(prev_quats[pb.name]) < 0.0:
            q = -q
        prev_quats[pb.name] = q.copy()
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = q
        pb.keyframe_insert(data_path="rotation_quaternion", frame=frame)
        if pb.name in ("Root", "Hips"):
            pb.location = loc
            pb.keyframe_insert(data_path="location", frame=frame)


def smooth_action(action):
    for fc in action.fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.handle_left_type = "AUTO_CLAMPED"
            kp.handle_right_type = "AUTO_CLAMPED"


def remove_protruding_chest_box(mesh_obj):
    bm = bmesh.new()
    bm.from_mesh(mesh_obj.data)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    pos_map = defaultdict(list)
    for v in bm.verts:
        k = (round(v.co.x, 4), round(v.co.y, 4), round(v.co.z, 4))
        pos_map[k].append(v.index)

    adj = defaultdict(set)
    mat0_verts = set()
    for f in bm.faces:
        if f.material_index != 0:
            continue
        vs = [v.index for v in f.verts]
        for a in vs:
            mat0_verts.add(a)
            k = (round(bm.verts[a].co.x, 4), round(bm.verts[a].co.y, 4), round(bm.verts[a].co.z, 4))
            for dup in pos_map[k]:
                if dup != a:
                    adj[a].add(dup)
            for b in vs:
                if a != b:
                    adj[a].add(b)

    visited = set()
    target_comp = None
    for vi in mat0_verts:
        if vi in visited:
            continue
        comp = set()
        q = deque([vi])
        visited.add(vi)
        while q:
            u = q.popleft()
            comp.add(u)
            for w in adj[u]:
                if w in mat0_verts and w not in visited:
                    visited.add(w)
                    q.append(w)
        xs = [bm.verts[i].co.x for i in comp]
        ys = [bm.verts[i].co.y for i in comp]
        zs = [bm.verts[i].co.z for i in comp]
        if (
            len(comp) <= 120
            and min(xs) > -0.05
            and max(xs) < 0.05
            and min(zs) > 1.28
            and max(zs) < 1.47
            and min(ys) < -0.15
        ):
            target_comp = comp
            break

    if target_comp is None:
        bm.free()
        print("Notice: protruding chest box component not present (already clean).")
        return

    del_faces = [f for f in bm.faces if f.material_index == 0 and any(v.index in target_comp for v in f.verts)]
    print(f"Removing protruding chest box: {len(del_faces)} faces, {len(target_comp)} verts")
    bmesh.ops.delete(bm, geom=del_faces, context="FACES")
    loose = [v for v in bm.verts if len(v.link_faces) == 0]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(mesh_obj.data)
    mesh_obj.data.update()
    bm.free()


def tuck_arms_in_action(arm, act, tuck_left=True, tuck_right=True, elbow_bend_bias=-0.42):
    if not act:
        return
    f_start = int(round(act.frame_range[0]))
    f_end = int(round(act.frame_range[1]))
    sample_frames = set()
    for fc in act.fcurves:
        if "UpperArm_L" in fc.data_path or "Hips" in fc.data_path:
            for kp in fc.keyframe_points:
                sample_frames.add(kp.co.x)
    if not sample_frames:
        sample_frames = set(range(f_start, f_end + 1, 4))
    frames = sorted(sample_frames)

    computed_quats = {}
    prev_quats = {}
    for fr in frames:
        arm.animation_data.action = act
        bpy.context.scene.frame_set(int(round(fr)))
        bpy.context.view_layer.update()
        aims = {}
        if tuck_left:
            ul = arm.pose.bones["UpperArm_L"]
            ll = arm.pose.bones["LowerArm_L"]
            du = (ul.tail - ul.head).normalized()
            dl = (ll.tail - ll.head).normalized()
            du_new = Vector((0.11, du.y, du.z)).normalized()
            dl_new = Vector((-0.06, min(dl.y, elbow_bend_bias), dl.z)).normalized()
            aims["UpperArm_L"] = (du_new, 0.14)
            aims["LowerArm_L"] = (dl_new, -0.35)
        if tuck_right:
            ur = arm.pose.bones["UpperArm_R"]
            lr = arm.pose.bones["LowerArm_R"]
            du = (ur.tail - ur.head).normalized()
            dl = (lr.tail - lr.head).normalized()
            du_new = Vector((-0.11, du.y, du.z)).normalized()
            dl_new = Vector((0.06, min(dl.y, elbow_bend_bias), dl.z)).normalized()
            aims["UpperArm_R"] = (du_new, -0.14)
            aims["LowerArm_R"] = (dl_new, 0.35)

        # Snapshot non-arm bones as evaluated at this frame, then aim arms cleanly with action=None
        snap_base = {
            pb.name: (pb.rotation_quaternion.copy(), pb.location.copy())
            for pb in arm.pose.bones
        }
        arm.animation_data.action = None
        for bname, (q, loc) in snap_base.items():
            arm.pose.bones[bname].rotation_mode = "QUATERNION"
            arm.pose.bones[bname].rotation_quaternion = q
            arm.pose.bones[bname].location = loc
        bpy.context.view_layer.update()

        for bname in ("UpperArm_L", "UpperArm_R"):
            if bname in aims:
                aim_bone_dir(arm, arm.pose.bones[bname], aims[bname][0], aims[bname][1])
        bpy.context.view_layer.update()
        for bname in ("LowerArm_L", "LowerArm_R"):
            if bname in aims:
                aim_bone_dir(arm, arm.pose.bones[bname], aims[bname][0], aims[bname][1])
        bpy.context.view_layer.update()

        computed_quats[fr] = {}
        for bname in aims:
            q = arm.pose.bones[bname].rotation_quaternion.copy()
            if bname in prev_quats and q.dot(prev_quats[bname]) < 0.0:
                q = -q
            prev_quats[bname] = q.copy()
            computed_quats[fr][bname] = q

    arm.animation_data.action = act
    for fr in frames:
        bpy.context.scene.frame_set(int(round(fr)))
        for bname, q in computed_quats[fr].items():
            pb = arm.pose.bones[bname]
            pb.rotation_mode = "QUATERNION"
            pb.rotation_quaternion = q
            pb.keyframe_insert(data_path="rotation_quaternion", frame=fr)
    smooth_action(act)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=MODEL_PATH)

    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    mesh_obj = next(o for o in bpy.data.objects if o.type == "MESH")

    remove_protruding_chest_box(mesh_obj)

    track_map = {}
    track_actions = {}
    if arm.animation_data:
        for tr in list(arm.animation_data.nla_tracks):
            if tr.strips and tr.strips[0].action:
                track_map[tr.name] = tr
                track_actions[tr.name] = tr.strips[0].action

    # 1. Re-author relaxed IDLE (96 frames = 4.0s @ 24fps)
    act_idle = track_actions.get("idle") or bpy.data.actions.new("idle_Armature")
    act_idle.fcurves.clear()
    idle_keyframes = [
        (
            0,
            {"Hips": (0.01, 0.01, 0.015), "Spine": (0.015, 0.0, -0.010), "Chest": (0.025, 0.012, 0.0), "Neck": (-0.012, -0.020, 0.0), "Head": (-0.018, -0.032, 0.012), "UpperLeg_L": (0.04, 0.0, 0.0), "LowerLeg_L": (-0.08, 0.0, 0.0), "Foot_L": (0.04, 0.0, 0.0), "UpperLeg_R": (-0.01, 0.0, 0.0), "LowerLeg_R": (-0.04, 0.0, 0.0), "Foot_R": (0.05, 0.0, 0.0)},
            {"UpperArm_L": ((0.11, 0.07, -0.99), 0.15), "LowerArm_L": ((-0.08, -0.42, -0.90), -0.35), "UpperArm_R": ((-0.11, 0.07, -0.99), -0.15), "LowerArm_R": ((0.08, -0.43, -0.90), 0.35)},
            (0.0, 0.0, -0.002),
        ),
        (
            24,
            {"Hips": (0.005, -0.01, 0.005), "Spine": (-0.012, 0.0, -0.004), "Chest": (-0.015, -0.012, 0.0), "Neck": (0.010, 0.022, 0.0), "Head": (0.016, 0.042, -0.012), "UpperLeg_L": (0.03, 0.0, 0.0), "LowerLeg_L": (-0.06, 0.0, 0.0), "Foot_L": (0.03, 0.0, 0.0), "UpperLeg_R": (0.01, 0.0, 0.0), "LowerLeg_R": (-0.06, 0.0, 0.0), "Foot_R": (0.05, 0.0, 0.0)},
            {"UpperArm_L": ((0.12, 0.05, -0.99), 0.14), "LowerArm_L": ((-0.07, -0.46, -0.88), -0.35), "UpperArm_R": ((-0.12, 0.05, -0.99), -0.14), "LowerArm_R": ((0.07, -0.47, -0.88), 0.35)},
            (0.0, 0.0, 0.003),
        ),
        (
            48,
            {"Hips": (0.01, -0.015, -0.012), "Spine": (0.015, 0.0, 0.010), "Chest": (0.022, -0.016, 0.0), "Neck": (-0.012, 0.030, 0.008), "Head": (-0.020, 0.050, 0.014), "UpperLeg_L": (0.01, 0.0, 0.0), "LowerLeg_L": (-0.04, 0.0, 0.0), "Foot_L": (0.03, 0.0, 0.0), "UpperLeg_R": (0.04, 0.0, 0.0), "LowerLeg_R": (-0.08, 0.0, 0.0), "Foot_R": (0.04, 0.0, 0.0)},
            {"UpperArm_L": ((0.11, 0.08, -0.99), 0.16), "LowerArm_L": ((-0.09, -0.40, -0.91), -0.35), "UpperArm_R": ((-0.11, 0.06, -0.99), -0.16), "LowerArm_R": ((0.09, -0.45, -0.89), 0.35)},
            (0.0, 0.0, -0.002),
        ),
        (
            72,
            {"Hips": (0.005, 0.005, 0.004), "Spine": (-0.010, 0.0, 0.002), "Chest": (-0.012, 0.012, 0.0), "Neck": (0.012, -0.012, -0.006), "Head": (0.018, -0.022, -0.010), "UpperLeg_L": (0.03, 0.0, 0.0), "LowerLeg_L": (-0.06, 0.0, 0.0), "Foot_L": (0.03, 0.0, 0.0), "UpperLeg_R": (0.01, 0.0, 0.0), "LowerLeg_R": (-0.05, 0.0, 0.0), "Foot_R": (0.04, 0.0, 0.0)},
            {"UpperArm_L": ((0.12, 0.06, -0.99), 0.15), "LowerArm_L": ((-0.08, -0.44, -0.89), -0.35), "UpperArm_R": ((-0.12, 0.07, -0.99), -0.15), "LowerArm_R": ((0.08, -0.42, -0.90), 0.35)},
            (0.0, 0.0, 0.003),
        ),
    ]
    idle_snaps = [(fr, compute_pose_snapshot(arm, r_eul, a_aim, h_loc)) for fr, r_eul, a_aim, h_loc in idle_keyframes]
    idle_snaps.append((96, idle_snaps[0][1]))
    prev_q = {}
    for fr, snap in idle_snaps:
        key_snapshot(arm, act_idle, fr, snap, prev_q)
    smooth_action(act_idle)
    if "idle" in track_map:
        st = track_map["idle"].strips[0]
        st.action_frame_start = 0
        st.action_frame_end = 96
        st.frame_start = 0
        st.frame_end = 96

    # 2. Author conversational TALK clip (96 frames = 4.0s @ 24fps)
    act_talk = track_actions.get("talk") or bpy.data.actions.new("talk_Armature")
    act_talk.fcurves.clear()
    talk_keyframes = [
        (
            0,
            {"Hips": (0.01, 0.02, 0.02), "Spine": (0.02, 0.01, -0.01), "Chest": (0.035, 0.035, 0.0), "Neck": (-0.01, -0.02, 0.0), "Head": (-0.02, -0.04, 0.01), "UpperLeg_L": (0.04, 0.0, 0.0), "LowerLeg_L": (-0.08, 0.0, 0.0), "Foot_L": (0.04, 0.0, 0.0), "UpperLeg_R": (-0.01, 0.0, 0.0), "LowerLeg_R": (-0.04, 0.0, 0.0), "Foot_R": (0.05, 0.0, 0.0)},
            {"UpperArm_L": ((0.11, 0.07, -0.99), 0.15), "LowerArm_L": ((-0.08, -0.42, -0.90), -0.35),
             "UpperArm_R": ((-0.08, -0.20, -0.98), -0.22), "LowerArm_R": ((0.14, -0.88, 0.20), 0.45)},
            (0.0, 0.0, -0.002),
        ),
        (
            24,
            {"Hips": (0.015, 0.0, 0.01), "Spine": (0.03, -0.02, 0.0), "Chest": (0.045, -0.03, -0.01), "Neck": (0.02, 0.04, 0.01), "Head": (0.035, 0.075, 0.02), "UpperLeg_L": (0.03, 0.0, 0.0), "LowerLeg_L": (-0.06, 0.0, 0.0), "Foot_L": (0.03, 0.0, 0.0), "UpperLeg_R": (0.01, 0.0, 0.0), "LowerLeg_R": (-0.06, 0.0, 0.0), "Foot_R": (0.05, 0.0, 0.0)},
            {"UpperArm_L": ((0.12, 0.05, -0.99), 0.14), "LowerArm_L": ((-0.07, -0.45, -0.89), -0.35),
             "UpperArm_R": ((-0.10, -0.26, -0.96), -0.26), "LowerArm_R": ((0.18, -0.84, 0.34), 0.55)},
            (0.0, 0.0, 0.002),
        ),
        (
            48,
            {"Hips": (0.01, -0.02, -0.015), "Spine": (0.015, 0.01, 0.01), "Chest": (0.02, 0.025, 0.01), "Neck": (-0.01, -0.01, -0.01), "Head": (-0.03, -0.05, -0.015), "UpperLeg_L": (0.01, 0.0, 0.0), "LowerLeg_L": (-0.04, 0.0, 0.0), "Foot_L": (0.03, 0.0, 0.0), "UpperLeg_R": (0.04, 0.0, 0.0), "LowerLeg_R": (-0.08, 0.0, 0.0), "Foot_R": (0.04, 0.0, 0.0)},
            {"UpperArm_L": ((0.11, 0.08, -0.99), 0.16), "LowerArm_L": ((-0.09, -0.40, -0.91), -0.35),
             "UpperArm_R": ((-0.07, -0.16, -0.98), -0.20), "LowerArm_R": ((0.10, -0.92, 0.08), 0.40)},
            (0.0, 0.0, -0.002),
        ),
        (
            72,
            {"Hips": (0.015, 0.01, 0.005), "Spine": (0.03, 0.02, 0.0), "Chest": (0.04, 0.04, 0.0), "Neck": (0.01, 0.02, 0.0), "Head": (0.025, 0.035, 0.015), "UpperLeg_L": (0.03, 0.0, 0.0), "LowerLeg_L": (-0.06, 0.0, 0.0), "Foot_L": (0.03, 0.0, 0.0), "UpperLeg_R": (0.01, 0.0, 0.0), "LowerLeg_R": (-0.05, 0.0, 0.0), "Foot_R": (0.04, 0.0, 0.0)},
            {"UpperArm_L": ((0.12, 0.06, -0.99), 0.15), "LowerArm_L": ((-0.08, -0.43, -0.90), -0.35),
             "UpperArm_R": ((-0.09, -0.22, -0.97), -0.24), "LowerArm_R": ((0.16, -0.86, 0.26), 0.50)},
            (0.0, 0.0, 0.002),
        ),
    ]
    talk_snaps = [(fr, compute_pose_snapshot(arm, r_eul, a_aim, h_loc)) for fr, r_eul, a_aim, h_loc in talk_keyframes]
    talk_snaps.append((96, talk_snaps[0][1]))
    prev_q = {}
    for fr, snap in talk_snaps:
        key_snapshot(arm, act_talk, fr, snap, prev_q)
    smooth_action(act_talk)

    if "talk" not in track_map:
        tr_talk = arm.animation_data.nla_tracks.new()
        tr_talk.name = "talk"
        st_talk = tr_talk.strips.new("talk", 0, act_talk)
        st_talk.name = "talk"
    else:
        st_talk = track_map["talk"].strips[0]
    st_talk.action_frame_start = 0
    st_talk.action_frame_end = 96
    st_talk.frame_start = 0
    st_talk.frame_end = 96

    # 3. Tuck arms closer to torso in locomotion/interaction clips (zero A-pose splay)
    tuck_arms_in_action(arm, track_actions.get("walk"), tuck_left=True, tuck_right=True, elbow_bend_bias=-0.45)
    tuck_arms_in_action(arm, track_actions.get("carry_walk"), tuck_left=True, tuck_right=True, elbow_bend_bias=-0.42)
    tuck_arms_in_action(arm, track_actions.get("reach_counter"), tuck_left=True, tuck_right=False, elbow_bend_bias=-0.42)
    tuck_arms_in_action(arm, track_actions.get("turn_leave"), tuck_left=True, tuck_right=True, elbow_bend_bias=-0.45)

    arm.animation_data.action = None
    reset_all_pose(arm)

    bpy.ops.export_scene.gltf(
        filepath=MODEL_PATH,
        export_format="GLB",
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=88,
        export_skins=True,
        export_def_bones=False,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_optimize_animation_size=True,
    )
    print(f"Updated {MODEL_PATH} ({os.path.getsize(MODEL_PATH)/1024.0:.1f} KB)")


if __name__ == "__main__":
    main()
