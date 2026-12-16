import * as T from 'three';
import { randomSeed } from './buildings.js';
const sunDir = new T.Vector3(-0.85, 0.88, 0.53).normalize();
export function world(scene) {
  scene.background = new T.Color(0xbde2fa);
  scene.fog = new T.FogExp2(0xc0e1f3, 0.00485);
  const hemi = new T.HemisphereLight(0xb6d5ff, 0xb6a89b, 1.32);
  const sun = new T.DirectionalLight(0xffefd7, 3.54);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -114, right: 114, top: 114, bottom: -114, near: 1, far: 415 });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.normalBias = 0.068;
  sun.shadow.bias = -0.00016;
  sun.shadow.radius = 2;
  scene.add(hemi, sun, sun.target);
  const sky = new T.Mesh(
    new T.SphereGeometry(780, 40, 20),
    new T.ShaderMaterial({
      uniforms: { sun: { value: sunDir } },
      vertexShader: `varying vec3 dir;
  void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 dir;uniform vec3 sun;
  float hash(vec2 p){vec3 p3=fract(vec3(p.xyx)*.1031);p3+=dot(p3,p3.yzx+33.33);return fract((p3.x+p3.y)*p3.z);}
  float noise(vec2 p){vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
   return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.)),u.x),u.y);}
  void main(){
   vec3 d=normalize(dir);float h=max(d.y,0.);
   vec3 c=mix(vec3(.69,.85,.96),vec3(.065,.373,.84),smoothstep(.0,.48,h));c=mix(c,vec3(.018,.19,.55),smoothstep(.28,1.,h));
   vec2 p=d.xz/(h+.03)*1.2;
   float n=.5*noise(p)+.25*noise(p*2.15+11.)+.13*noise(p*4.4)+.065*noise(p*9.)+.045*noise(p*18.);
   c=mix(c,mix(vec3(.8,.87,.96),vec3(1.),smoothstep(.51,.68,n)),smoothstep(.542,.688,n)*smoothstep(.01,.27,h)*.82);
   float a=max(0.,dot(d,sun));c+=vec3(1.,.88,.59)*(.45*pow(a,9.)+pow(a,300.)+5.*pow(a,2000.));
   gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
  }`,
      side: T.BackSide,
      depthWrite: false,
    }),
  );
  sky.renderOrder = 60;
  scene.add(sky);
  const sea = new T.Mesh(new T.PlaneGeometry(1500, 1500), new T.MeshLambertMaterial({ color: 0x378fa7 }));
  sea.rotation.x = -Math.PI * 0.5;
  sea.position.y = -1.24;
  sea.receiveShadow = true;
  const tide = { value: 0 };
  sea.material.onBeforeCompile = (shader) => {
    shader.uniforms.seconds = tide;
    shader.vertexShader =
      'varying vec3 seaPos;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
       seaPos = (modelMatrix * vec4(position,1.)).xyz;`,
      );
    shader.fragmentShader =
      `varying vec3 seaPos;
    uniform float seconds;
    float seaHash(vec2 p){
      vec3 v = fract(vec3(p.xyx)*.1031);
      v += dot(v,v.yzx+33.33);
      return fract((v.x+v.y)*v.z);
    }
    float water(vec2 p) {
      vec2 i=floor(p),u=fract(p);
      u=u*u*(3.-2.*u);
      return mix(mix(seaHash(i),seaHash(i+vec2(1.,0.)),u.x),
        mix(seaHash(i+vec2(0.,1.)),seaHash(i+1.),u.x),u.y);
    }
    ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      vec3 eye = normalize(cameraPosition - seaPos);
      vec2 uv = seaPos.xz;
      float t = seconds*.55;
      float swell = water(uv*vec2(.24,.74)+vec2(.27*t,t));
      float ripple = water(uv*vec2(.55,1.37)+vec2(t,-1.3*t)+swell);
      vec3 normalSea = normalize(vec3((swell-.5)*.24,1.,(ripple-.5)*.48));
      float fresnel = pow(1.-clamp(dot(eye,normalSea),0.,1.),4.);
      vec3 r = reflect(-eye,normalSea);
      float specular = pow(max(dot(r,normalize(vec3(-.85,.88,.53))),0.),130.);
      float edge = min(length(max(abs(uv)-182.,0.)),
        length(max(abs(uv-vec2(26.,208.))-vec2(52.,26.),0.)));
      float shore = smoothstep(0.,14.,edge);
      outgoingLight *= (.55+shore*.41) * (.69+.31*swell+.27*ripple);
      outgoingLight += vec3(.24,.38,.50)*fresnel*(.32+.68*shore);
      outgoingLight += vec3(1.,.88,.67)*specular * 1.65;
      outgoingLight += vec3(.13,.21,.23)*(1.-smoothstep(.0,.56,edge))*swell;
      #include <opaque_fragment>`,
      );
  };
  scene.add(sea);
  const island = new T.Mesh(new T.BoxGeometry(364, 2, 364), new T.MeshLambertMaterial({ color: 0x737a7d }));
  island.position.y = -1.02;
  scene.add(island);
  const quay = new T.Mesh(new T.BoxGeometry(104, 2, 52), island.material);
  quay.position.set(26, -1.02, 208);
  scene.add(quay);
  const mountains = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 1),
    new T.MeshLambertMaterial({ flatShading: true }),
    132,
  );
  const tmp = new T.Object3D(),
    rand = randomSeed(7897);
  for (let i = 0; i < 132; i++) {
    let a = (i * 6.28) / 132,
      D = 345 + rand() * 129 + 180 * Math.max(0, Math.cos(a));
    tmp.position.set(Math.sin(a) * D, -26, Math.cos(a) * D);
    tmp.scale.set(rand() * 71 + 43, 42 + rand() * 88, rand() * 70 + 48);
    tmp.rotation.y = rand() * 6.28;
    tmp.updateMatrix();
    mountains.setMatrixAt(i, tmp.matrix);
    mountains.setColorAt(i, new T.Color(0x508487).multiplyScalar(rand() * 0.42 + 0.67));
  }
  scene.add(mountains);
  const focus = new T.Vector3(1e4, 0, 0),
    tmpVec = new T.Vector3();
  return (camera, elapsed = 0) => {
    sky.position.copy(camera.position);
    tide.value = elapsed;
    scene.fog.density = 0.00485 - 0.0021 * T.MathUtils.smoothstep(camera.position.z, 155, 311);
    camera.getWorldDirection(tmpVec).multiplyScalar(44).add(camera.position);
    tmpVec.y = Math.min(98, Math.max(14, tmpVec.y));
    if (camera.position.z > 280 && tmpVec.z > 250) tmpVec.z = 225;
    if (focus.distanceToSquared(tmpVec) > 30 * 30) {
      focus.copy(tmpVec);
      sun.target.position.copy(focus);
      sun.position.copy(focus).addScaledVector(sunDir, 222);
      return true;
    }
    return false;
  };
}
export const cube = new T.BoxGeometry(1, 1, 1);
const material = new T.MeshLambertMaterial();
material.onBeforeCompile = (shader) => {
  shader.vertexShader =
    'varying float pane;varying float altitude;\n' +
    shader.vertexShader.replace(
      '#include <color_vertex>',
      `#include <color_vertex>
   pane=step(instanceColor.r,-0.0001);vColor.r=abs(vColor.r);
   altitude=(modelMatrix*instanceMatrix*vec4(position,1.)).y;`,
    );
  shader.fragmentShader =
    'varying float pane;varying float altitude;\n' +
    shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
   if(pane>0.5){
     vec3 R=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
     float t=atan(R.z,R.x)*5.;
     float height=fract(sin(floor(t)*19.235)*491.315)*.39-.17;
     float skyline=smoothstep(height-.006,height+.006,R.y);
     float streak=.5+.5*cos(t*3.+R.y*10.);
     vec3 reflected=mix(vec3(.018,.058,.116),vec3(.187,.52,.79),skyline);
     reflected+=.20*streak*skyline;
     float edge=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
     outgoingLight=mix(outgoingLight*.71,reflected*(.64+.9*vColor.g),.4+edge*.49);
     outgoingLight+=vec3(.8,.92,1.)*pow(max(0.,dot(R,normalize(vec3(-.85,.88,.53)))),110.);
   }
   outgoingLight*=.68+.32*smoothstep(-1.,15.,altitude);
   #include <opaque_fragment>`,
    );
};
// A whole building shares an instance buffer. Detached pieces reuse the same material.
export function makeBatch(scene, nodes) {
  let size = 0;
  for (const n of nodes) size += n.parts.length;
  const mesh = new T.InstancedMesh(cube, material, size);
  const matrix = new T.Matrix4(),
    color = new T.Color(),
    dimensions = new T.Vector3();
  mesh.castShadow = mesh.receiveShadow = true;
  scene.add(mesh);
  const signs = new Set();
  function write(nodes, aliveOnly = false) {
    let i = 0;
    for (const p of signs) if (p.parent === mesh) mesh.remove(p);
    signs.clear();
    for (const n of nodes) {
      if (aliveOnly && !n.alive) continue;
      for (const part of n.parts) {
        if (part.tiltX) matrix.makeRotationX(part.tiltX).scale(dimensions.set(part.w, part.h, part.d));
        else matrix.makeScale(part.w, part.h, part.d);
        matrix.setPosition(part.x, part.y, part.z);
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i++, color.setRGB(part.r, part.g, part.b));
      }
      if (n.signs)
        for (const p of n.signs) {
          mesh.add(p);
          signs.add(p);
        }
    }
    mesh.count = i;
    mesh.visible = i > 0;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  write(nodes);
  return {
    mesh,
    size,
    write,
    dispose() {
      mesh.removeFromParent();
      mesh.dispose();
    },
  };
}
