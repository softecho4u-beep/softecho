import { useRef, useEffect, useState, useMemo } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const VS = `
uniform float u_volume;
uniform float u_time;
varying float v_noise;
void main() {
  v_noise = u_volume;
  vec3 pos = position + normal * u_volume * 0.8;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}`;

const FS = `
uniform float u_volume;
varying float v_noise;
void main() {
  vec3 col = mix(vec3(0.05, 0.1, 0.3), vec3(0.8, 0.4, 0.1), u_volume);
  gl_FragColor = vec4(col, 1.0);
}`;

// 全局音频数据 ref（在组件外，避免任何 React 传递问题）
const audioRef = { current: { volume: 0 } };

function Sphere() {
  const mat = useRef();
  const uniforms = useMemo(() => ({
    u_volume: { value: 0 },
    u_time: { value: 0 },
  }), []);

  useFrame(({ clock }) => {
    if (!mat.current) return;
    uniforms.u_volume.value = audioRef.current.volume;
    uniforms.u_time.value = clock.getElapsedTime();
  });

  return (
    <mesh>
      <sphereGeometry args={[1.5, 64, 64]} />
      <shaderMaterial
        ref={mat}
        uniforms={uniforms}
        vertexShader={VS}
        fragmentShader={FS}
      />
    </mesh>
  );
}

export default function App() {
  const [vol, setVol] = useState(0);
  const [started, setStarted] = useState(false);

  const start = async () => {
    setStarted(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const ana = ctx.createAnalyser();
      ana.fftSize = 256;
      src.connect(ana);
      const buf = new Uint8Array(ana.frequencyBinCount);
      let baseline = -1;
      let frames = 0;

      const tick = () => {
        ana.getByteFrequencyData(buf);
        const avg = buf.reduce((a,b)=>a+b,0) / buf.length;
        if (baseline < 0 || frames < 30) {
          baseline = baseline < 0 ? avg : baseline * 0.9 + avg * 0.1;
          frames++;
        } else {
          if (avg < baseline * 1.3) baseline = baseline * 0.99 + avg * 0.01;
        }
        const excess = Math.max(0, avg - baseline);
        const v = Math.min(excess / 6, 1.0);
        audioRef.current.volume = v;
        setVol(v);
        requestAnimationFrame(tick);
      };
      tick();
    } catch(e) {
      console.error(e);
    }
  };

  return (
    <div style={{ width:"100vw", height:"100vh", background:"#040407" }}>
      <Canvas camera={{ position:[0,0,4], fov:45 }}>
        <Sphere />
      </Canvas>
      <div style={{
        position:"fixed", top:20, left:20,
        color:"#fff", fontFamily:"monospace", fontSize:13
      }}>
        音量: {(vol*100).toFixed(1)}%
      </div>
      {!started && (
        <div onClick={start} style={{
          position:"fixed", inset:0,
          display:"flex", alignItems:"center", justifyContent:"center",
          color:"rgba(255,255,255,0.4)", fontSize:14, letterSpacing:"0.3em",
          cursor:"pointer", textTransform:"uppercase"
        }}>
          点击开始
        </div>
      )}
    </div>
  );
}
