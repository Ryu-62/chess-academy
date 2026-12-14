"""Render the original dashboard still life with Blender in background mode."""
import bpy, math
from mathutils import Vector
from pathlib import Path
b = bpy
b.ops.wm.read_factory_settings(use_empty=True)
scene = b.context.scene
def material(name, rgb, metal=0, grain=False):
    mat = b.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    surf = nodes.get('Principled BSDF')
    surf.inputs['Base Color'].default_value = (*rgb, 1)
    surf.inputs['Metallic'].default_value = metal
    surf.inputs['Roughness'].default_value = .27 if metal else .36
    if grain:
        tex = nodes.new('ShaderNodeTexNoise')
        tex.inputs['Scale'].default_value = 6
        coords = nodes.new('ShaderNodeTexCoord')
        mapping = nodes.new('ShaderNodeVectorMath')
        mapping.operation = 'MULTIPLY'
        mapping.inputs[1].default_value = (8, 1, 2)
        link = mat.node_tree.links.new
        link(coords.outputs['Generated'], mapping.inputs[0])
        link(mapping.outputs[0], tex.inputs[0])
        ramp = nodes.new('ShaderNodeValToRGB')
        for e, k in zip(ramp.color_ramp.elements, [.64, 1.13]):
            e.color = (*[min(1,c*k) for c in rgb], 1)
        link(tex.outputs['Fac'],ramp.inputs[0])
        link(ramp.outputs[0],surf.inputs['Base Color'])
    return mat
ivory=material('Honey boxwood',(.67,.38,.145),grain=True)
dark=material('Ebony',(.047,.031,.022),grain=True)
lightTile=material('Chestnut',(.32,.16,.061),grain=True)
darkTile=material('Walnut',(.082,.044,.026),grain=True)
ground=material('Studio',(.021,.023,.022))
def cube(name, pos, size, mat, bevel=0):
    b.ops.mesh.primitive_cube_add(size=1,location=pos)
    obj=b.context.object
    obj.name=name
    obj.dimensions=size
    b.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bevel:
        mod=obj.modifiers.new('Edge','BEVEL'); mod.width=bevel; mod.segments=3
        obj.modifiers.new('Normals','WEIGHTED_NORMAL')
    obj.data.materials.append(mat)
def turn(name,x,y,profile,mat,scale=1):
    vertices=[]; faces=[]; slices=72
    for h,r in profile:
        for i in range(slices):
            a=2*math.pi*i/slices
            vertices.append((x+scale*r*math.cos(a),y+scale*r*math.sin(a),scale*h))
    for j in range(len(profile)-1):
        for i in range(slices):
            k=j*slices+i; n=j*slices+(i+1)%slices
            faces.append((k,n,n+slices,k+slices))
    mesh=b.data.meshes.new(name); mesh.from_pydata(vertices,[],faces)
    obj=b.data.objects.new(name,mesh);scene.collection.objects.link(obj);mesh.materials.append(mat)
    for face in mesh.polygons: face.use_smooth=True
def ball(x,y,z,r,mat):
    b.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=32,radius=r,location=(x,y,z))
    obj=b.context.object; obj.data.materials.append(mat)
    for f in obj.data.polygons:f.use_smooth=True
base=[(.005,.0),(.005,.38),(.035,.43),(.09,.445),(.15,.42),(.17,.38),(.195,.39),(.22,.365),(.26,.33),(.32,.34),(.38,.31),(.42,.265)]
def piece(kind,x,y,mat,size=1):
    profile=base[:]
    if kind=='pawn':
        profile += [(.48,.24),(.65,.16),(.82,.14),(.95,.18),(.98,.24),(1.06,.24),(1.12,.16),(1.15,.0)]
        ball(x,y,size*1.31,size*.25,mat)
    else:
        profile += [(.5,.24),(.72,.185),(1.04,.14),(1.30,.15),(1.48,.19),(1.57,.255),(1.59,.36),(1.65,.37),(1.72,.285),(1.76,.30),(1.81,.28)]
        if kind=='king':
            profile += [(1.83,.17),(1.93,.195),(2.14,.32),(2.19,.32),(2.25,.19),(2.29,.105),(2.33,.10),(2.34,0)]
            cube('Finial', (x,y,size*2.52),(.102*size,.13*size,.46*size),mat,.014)
            cube('Cross',(x,y,size*2.57),(.34*size,.13*size,.11*size),mat,.014)
        elif kind=='queen':
            profile += [(1.83,.15),(2,.19),(2.19,.35),(2.25,.33),(2.28,.20),(2.35,.10),(2.36,0)]
            ball(x,y,size*2.41,size*.114,mat)
        else:
            profile += [(1.82,.12),(1.9,.23),(2.02,.28),(2.20,.23),(2.40,.06),(2.43,0)]
            ball(x,y,size*2.45,size*.077,mat)
    turn(kind,x,y,profile,mat,size)
cube('Plinth',(0,0,-.22),(8.55,8.55,.36),dark,.075)
for x in range(8):
    for y in range(8):
        cube('Square',(x-3.5,y-3.5,-.034),(1,1,.067),darkTile if (x+y)%2==0 else lightTile,.009)
cube('Floor',(0,0,-.46),(200,200,.12),ground)
piece('king',1.5,.5,ivory,1.17)
piece('bishop',-.5,1.5,dark,1.03)
piece('queen',2.5,2.5,dark,1.11)
piece('pawn',.5,-.5,ivory,.95)
piece('pawn',2.5,-1.5,dark,1.02)
piece('pawn',-1.5,2.5,ivory,.89)
def point(obj,target):obj.rotation_euler=(Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()
def area(pos,energy,color,size):
    b.ops.object.light_add(type='AREA',location=pos);o=b.context.object;o.data.energy=energy;o.data.color=color;o.data.shape='DISK';o.data.size=size;point(o,(0,0,1))
area((-3,-4,8),850,(1,.79,.57),6)
area((2,5,6),1300,(1,.84,.59),4)
area((6,-3,3),240,(.78,.83,1),5)
b.ops.object.camera_add(location=(5.6,-10,5.4))
cam=b.context.object;point(cam,(.7,.7,1.15));cam.data.lens=48;scene.camera=cam
scene.world=b.data.worlds.new('Studio');scene.world.color=(.12,.12,.12)
scene.render.engine='CYCLES';scene.cycles.samples=32;scene.cycles.use_denoising=False
scene.render.resolution_x=1200;scene.render.resolution_y=630;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=91
scene.render.filepath=str(Path(__file__).resolve().parents[1]/'public/chess-study.jpg')
b.ops.render.render(write_still=True)

