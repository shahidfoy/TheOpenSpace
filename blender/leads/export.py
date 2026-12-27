# (part of toma.py and sena.py) write the model as GLB; vrm.mjs then turns it into a VRM
def export():
    arm.name = 'Armature'
    for o in bpy.data.objects: o.select_set(o == arm or o.type == 'MESH')
    if 'cam' in bpy.data.objects: pose()
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{NAME}.glb', export_format='GLB', use_selection=True, export_skins=True, export_morph=True, export_morph_normal=True, export_animations=False,
        export_apply=False, export_attributes=False, export_image_format='AUTO', export_yup=True, export_def_bones=False, export_rest_position_armature=True, export_vertex_color='NONE')
    import json; json.dump(dict(chains=[(n, len(p)) for n, _, p in CHAINS], name=NAME), open(f'{OUT}/{NAME}.json', 'w'))
