import * as THREE from 'three';
import type { Element } from './spells';
export type EnemyKind = 'pursuer' | 'caster' | 'charger' | 'boss';
export type Theme = 'frost' | 'ember' | 'tempest';
export const ARENA_RADIUS=18;
export const POOLS = [{x:-3,z:-4,r:2.25},{x:5,z:4,r:2.1}];
export const PILLARS = [
  {x:-8,z:-6,r:0.9},{x:8,z:-6,r:0.9},{x:-9,z:7,r:0.9},{x:9,z:7,r:0.9}
];
export const COLORS: Record<Element,number> = {
  water:0x44caff, air:0xb5f5dc, fire:0xff653b, earth:0xd2a66c, cold:0x8f9fff, balance:0xe9a6ff
};
const THEMES: Record<Theme,{sky:number; floor:number; edge:number; glow:number}> = {
  frost:{sky:0x18283f,floor:0x344963,edge:0x526e88,glow:0x65cfff},
  ember:{sky:0x342029,floor:0x50363a,edge:0x775052,glow:0xff7545},
  tempest:{sky:0x1b2930,floor:0x30454a,edge:0x50636b,glow:0x7be7c0}
};
const material=(color:number,emissive=0) => new THREE.MeshStandardMaterial({color,emissive,flatShading:true,roughness:0.85});
function mesh(geometry:THREE.BufferGeometry, mat:THREE.Material, parent:THREE.Object3D, x=0,y=0,z=0) {
  const m=new THREE.Mesh(geometry,mat); m.position.set(x,y,z); parent.add(m); return m;
}
export function ring(radius:number, color:number, opacity=0.7): THREE.Mesh {
  const m=new THREE.Mesh(new THREE.RingGeometry(radius*0.94,radius,64),new THREE.MeshBasicMaterial({color,transparent:true,opacity,side:THREE.DoubleSide,depthWrite:false}));
  m.rotation.x=-Math.PI/2; return m;
}
export class View {
  readonly scene=new THREE.Scene();
  readonly camera=new THREE.PerspectiveCamera(65,1,0.1,90);
  readonly renderer:THREE.WebGLRenderer;
  readonly player:THREE.Group;
  readonly floorMat=material(0x344963);
  readonly edgeMat=material(0x526e88);
  readonly glowMat=material(0x65cfff,0x254c60);
  readonly fog:THREE.Fog;
  private readonly ray=new THREE.Raycaster();
  private readonly plane=new THREE.Plane(new THREE.Vector3(0,1,0),-0.15);
  private readonly target=new THREE.Vector3();
  private readonly cameraDir=new THREE.Vector3();
  private readonly hemisphere=new THREE.HemisphereLight(0xc8e4ff,0x514261,1.8);
  constructor(container:HTMLElement) {
    this.renderer=new THREE.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,1.5));
    this.renderer.outputColorSpace=THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);
    this.fog=new THREE.Fog(0x18283f,23,65);
    this.scene.fog=this.fog;
    this.scene.background=new THREE.Color(0x18283f);
    this.scene.add(this.hemisphere);
    const sun=new THREE.DirectionalLight(0xffe2ba,2.1); sun.position.set(8,18,10); this.scene.add(sun);
    const rim=new THREE.DirectionalLight(0x96aaff,1.2); rim.position.set(-12,9,-10); this.scene.add(rim);
    mesh(new THREE.CylinderGeometry(18.7,19.5,1,64),this.edgeMat,this.scene,0,-0.55,0);
    mesh(new THREE.CylinderGeometry(18,18,0.12,64),this.floorMat,this.scene,0,-0.06,0);
    for(const r of [4,8,13,17.4]) {
      const line=ring(r,0x86a4b7,0.22); line.position.y=0.015; this.scene.add(line);
    }
    const tileMat=material(0x425666);
    for(let i=0;i<48;i++) {
      const a=i/48*Math.PI*2;
      const block=mesh(new THREE.BoxGeometry(1.8,0.42,0.65),this.edgeMat,this.scene,Math.sin(a)*18.25,0.05,Math.cos(a)*18.25);
      block.rotation.y=a;
      const marker=mesh(new THREE.BoxGeometry(0.08,0.015,0.48),this.glowMat,this.scene,Math.sin(a)*16.9,0.022,Math.cos(a)*16.9);
      marker.rotation.y=a;
    }
    const poolMat=new THREE.MeshStandardMaterial({color:0x3e9ec7,emissive:0x12324c,transparent:true,opacity:0.72,flatShading:true});
    for(const p of POOLS) {
      mesh(new THREE.CylinderGeometry(p.r,p.r,0.025,16),poolMat,this.scene,p.x,0.025,p.z);
      const edge=ring(p.r,0x75d8ff,0.6);edge.position.set(p.x,0.05,p.z);this.scene.add(edge);
      const ripple=ring(p.r*0.57,0x75d8ff,0.35);ripple.position.set(p.x,0.051,p.z);this.scene.add(ripple);
    }
    for(const p of PILLARS) {
      mesh(new THREE.CylinderGeometry(1.05,1.15,0.25,8),tileMat,this.scene,p.x,0.12,p.z);
      mesh(new THREE.CylinderGeometry(0.67,0.88,1.35,6),this.edgeMat,this.scene,p.x,0.88,p.z);
      const crystal=mesh(new THREE.OctahedronGeometry(0.43),this.glowMat,this.scene,p.x,1.8,p.z);
      crystal.scale.y=1.5;
    }
    // Distant rock spires give the arena a silhouette without adding collision geometry.
    for(let i=0;i<30;i++) {
      const a=i*2.39996, r=26+(i%5)*2.3, h=3+(i*7%9);
      const rock=mesh(new THREE.CylinderGeometry(0.1,1.8+(i%3),h,5),this.edgeMat,this.scene,Math.sin(a)*r,h/2-3,Math.cos(a)*r);
      rock.rotation.z=Math.sin(i)*0.13;
    }
    this.player=this.makeWizard(); this.scene.add(this.player);
    this.resize();
  }
  private makeWizard():THREE.Group {
    const g=new THREE.Group(), robe=material(0x6656b5), trim=material(0xd7b478), face=material(0xd5a883);
    mesh(new THREE.CylinderGeometry(0.28,0.55,0.95,7),robe,g,0,0.78,0);
    mesh(new THREE.CylinderGeometry(0.49,0.52,0.1,7),trim,g,0,0.37,0);
    mesh(new THREE.SphereGeometry(0.26,8,6),face,g,0,1.41,0);
    mesh(new THREE.CylinderGeometry(0.47,0.5,0.07,8),trim,g,0,1.58,0);
    const hat=mesh(new THREE.ConeGeometry(0.34,0.65,7),robe,g,0,1.92,0); hat.rotation.z=-0.12;
    for(const side of [-1,1]) {
      const arm=mesh(new THREE.CylinderGeometry(0.12,0.16,0.65,6),robe,g,side*0.39,0.99,0);
      arm.rotation.z=side*0.25;
      mesh(new THREE.SphereGeometry(0.12,6,5),face,g,side*0.46,0.69,0);
    }
    const base=ring(0.53,0xa89cff,0.5); base.position.y=0.025; g.add(base);
    return g;
  }
  makeEnemy(kind:EnemyKind):THREE.Group {
    const g=new THREE.Group();
    const color={pursuer:0xe46052,caster:0xb17fe8,charger:0xe8a24e,boss:0xe95182}[kind];
    const body=material(color), dark=material(0x29273c), glow=material(color,color>>2);
    const scale=kind==='boss'?1.7:kind==='charger'?1.18:1;
    mesh(new THREE.IcosahedronGeometry(0.54,0),body,g,0,0.88,0).scale.set(1,1.1,0.8);
    mesh(new THREE.IcosahedronGeometry(0.31,0),dark,g,0,1.43,0);
    for(const s of [-1,1]) {
      const horn=mesh(new THREE.ConeGeometry(0.13,0.49,5),glow,g,s*0.22,1.68,0); horn.rotation.z=-s*0.4;
      mesh(new THREE.CylinderGeometry(0.13,0.16,0.53,5),dark,g,s*0.23,0.28,0);
      const arm=mesh(new THREE.IcosahedronGeometry(0.24,0),body,g,s*0.55,0.93,0); arm.scale.y=1.8;
    }
    if(kind==='caster') mesh(new THREE.OctahedronGeometry(0.24),glow,g,0,1.97,0);
    const base=ring(0.67,color,0.7); base.position.y=0.03; g.add(base);
    g.scale.setScalar(scale); this.scene.add(g); return g;
  }
  makeProjectile(element:Element):THREE.Mesh {
    const c=COLORS[element], m=new THREE.Mesh(new THREE.IcosahedronGeometry(0.23,1),material(c,c));
    this.scene.add(m); return m;
  }
  addRing(radius:number,color:number):THREE.Mesh {
    const m=ring(radius,color); this.scene.add(m); return m;
  }
  remove(obj:THREE.Object3D):void {
    obj.removeFromParent();
    obj.traverse(o=>{
      if(o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const mats=Array.isArray(o.material)?o.material:[o.material];
        for(const mat of mats) mat.dispose();
      }
    });
  }
  setTheme(theme:Theme):void {
    const t=THEMES[theme];
    (this.scene.background as THREE.Color).setHex(t.sky); this.fog.color.setHex(t.sky);
    this.floorMat.color.setHex(t.floor); this.edgeMat.color.setHex(t.edge); this.glowMat.color.setHex(t.glow);
    this.glowMat.emissive.setHex(t.glow).multiplyScalar(0.28);
  }
  quality(low:boolean):void { this.renderer.setPixelRatio(low?1:Math.min(window.devicePixelRatio||1,1.5)); this.resize(); }
  resize():void {
    const w=window.innerWidth,h=window.innerHeight;
    this.camera.aspect=w/h; this.camera.updateProjectionMatrix(); this.renderer.setSize(w,h);
  }
  cameraAt(x:number,z:number,yaw:number,pitch:number):void {
    const forward=new THREE.Vector3(-Math.sin(yaw),0,-Math.cos(yaw));
    const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw));
    const focus=new THREE.Vector3(x,1.35,z);
    const desired=focus.clone().addScaledVector(forward,-4.6*Math.cos(pitch)).addScaledVector(right,0.85);
    desired.y+=1.15-4.6*Math.sin(pitch);
    // Shorten the camera boom when a pillar or arena edge lies between it and the player.
    this.cameraDir.copy(desired).sub(focus);
    let fraction=1;
    for(let i=1;i<=20;i++) {
      const p=focus.clone().addScaledVector(this.cameraDir,i/20);
      if(Math.hypot(p.x,p.z)>18.4 || PILLARS.some(o=>Math.hypot(p.x-o.x,p.z-o.z)<o.r+0.2 && p.y<2.5)) {
        fraction=Math.max(0.08,(i-1)/20); break;
      }
    }
    this.camera.position.copy(focus).addScaledVector(this.cameraDir,fraction);
    this.camera.rotation.order='YXZ'; this.camera.rotation.y=yaw; this.camera.rotation.x=pitch;
    this.camera.updateMatrixWorld();
  }
  aim():THREE.Vector3 {
    this.ray.setFromCamera(new THREE.Vector2(0,0),this.camera);
    const hit=this.ray.ray.intersectPlane(this.plane,this.target);
    const p=hit?hit.clone():this.ray.ray.at(25,new THREE.Vector3());
    const length=Math.hypot(p.x,p.z); if(length>17.5) {p.x*=17.5/length;p.z*=17.5/length;}
    return p;
  }
  render():void {this.renderer.render(this.scene,this.camera);}
}
