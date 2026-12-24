"""2.3 F15：原创程序合成奶蛙音效（共振峰合成 + 包络，无任何版权素材）。
输出 4 段小体积 OGG（总计 <60KB）到 src/renderer/pet/audio/：
  laugh.ogg  「哟齁齁齁」四音节弹跳大笑
  happy.ogg  「咕呱！」开心双音
  eat.ogg    「啊呜嚼嚼」吃东西
  hurry.ogg  「叮铃慌！」开会催促双音
"""
import os, subprocess, tempfile, wave
import numpy as np

SR = 24000
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'renderer', 'pet', 'audio')
os.makedirs(OUT, exist_ok=True)


def biquad_bandpass(x, f0, Q):
    """二阶谐振带通滤波器（模拟口腔共振峰）"""
    w0 = 2 * np.pi * f0 / SR
    alpha = np.sin(w0) / (2 * Q)
    b0 = alpha
    b1 = 0.0
    b2 = -alpha
    a0 = 1.0 + alpha
    a1 = -2.0 * np.cos(w0)
    a2 = 1.0 - alpha
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0
    y = np.zeros_like(x)
    x1 = x2 = y1 = y2 = 0.0
    for i in range(len(x)):
        xi = x[i]
        yi = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2
        x2 = x1; x1 = xi; y2 = y1; y1 = yi
        y[i] = yi
    return y


def vowel_syllable(dur, f_start, f_peak, f_end, formants, breath=0.0, croak=0.0, rng=None):
    n = int(SR * dur)
    t = np.linspace(0, dur, n, endpoint=False)
    u = t / dur
    # 抛物线音高曲线（弹跳感）
    f0 = f_start * (1 - u) ** 2 + 2 * f_peak * u * (1 - u) + f_end * u ** 2
    f0 = f0 * (1.0 + 0.018 * np.sin(2 * np.pi * 6.5 * t))
    phase = 2 * np.pi * np.cumsum(f0) / SR
    # 锯齿 + 谐波模拟声带脉冲（比纯正弦更有「人/蛙声」质感）
    glottal = (
        0.55 * np.sin(phase)
        + 0.32 * np.sin(2 * phase)
        + 0.18 * np.sin(3 * phase)
        + 0.10 * np.sin(4 * phase)
        + 0.05 * np.sin(5 * phase)
    )
    if croak > 0:
        # 轻微蛙鸣颗粒感
        glottal *= (1.0 - croak * 0.35 * (0.5 + 0.5 * np.sin(2 * np.pi * 42 * t)))
    # 声门包络
    att = min(0.025, dur * 0.18)
    rel = min(0.06, dur * 0.35)
    env = np.ones(n)
    na, nr = max(1, int(att * SR)), max(1, int(rel * SR))
    env[:na] = np.linspace(0, 1, na) ** 0.7
    env[-nr:] = np.linspace(1, 0, nr) ** 1.3
    src = glottal * env

    # 气音 /h/ 开头（让「齁」有呼气笑声感）
    if breath > 0 and rng is not None:
        nb = min(n, int(0.045 * SR))
        noise = rng.normal(0, 1, n)
        benv = np.zeros(n)
        benv[:nb] = np.sin(np.linspace(0, np.pi, nb)) ** 0.8
        src = src + breath * noise * benv

    out = np.zeros(n)
    for freq, Q, gain in formants:
        out += gain * biquad_bandpass(src, freq, Q)
    return out


def make_laugh():
    """哟-齁-齁-齁！"""
    rng = np.random.default_rng(2026)
    # /o/ 共振峰（略偏卡通高音，像圆滚滚的小青蛙大笑）
    f_yo = [(520, 4.5, 1.0), (1050, 5.5, 0.75), (2600, 7.0, 0.25)]
    f_ho = [(480, 4.2, 1.0), (880, 5.2, 0.8), (2450, 7.0, 0.22)]
    s1 = vowel_syllable(0.20, 225, 315, 250, f_yo, breath=0.05, croak=0.4, rng=rng)
    g1 = np.zeros(int(0.045 * SR))
    s2 = vowel_syllable(0.17, 290, 345, 245, f_ho, breath=0.42, croak=0.5, rng=rng)
    g2 = np.zeros(int(0.040 * SR))
    s3 = vowel_syllable(0.17, 270, 325, 225, f_ho, breath=0.45, croak=0.5, rng=rng)
    g3 = np.zeros(int(0.045 * SR))
    s4 = vowel_syllable(0.26, 255, 305, 195, f_ho, breath=0.45, croak=0.6, rng=rng)
    return np.concatenate([s1, g1, s2, g2, s3, g3, s4])


def make_happy():
    """咕-呱！开心双音"""
    rng = np.random.default_rng(7)
    f1 = [(420, 4.5, 1.0), (920, 5.0, 0.7), (2300, 6.0, 0.2)]
    f2 = [(680, 4.0, 1.0), (1320, 5.0, 0.8), (2600, 6.5, 0.25)]
    s1 = vowel_syllable(0.13, 210, 260, 240, f1, breath=0.08, croak=0.7, rng=rng)
    g = np.zeros(int(0.04 * SR))
    s2 = vowel_syllable(0.21, 260, 385, 340, f2, breath=0.10, croak=0.5, rng=rng)
    return np.concatenate([s1, g, s2])


def make_eat():
    """啊呜-嚼嚼"""
    rng = np.random.default_rng(13)
    fa = [(650, 4.0, 1.0), (1180, 5.0, 0.7), (2400, 6.0, 0.2)]
    fm = [(360, 4.5, 1.0), (760, 5.0, 0.6)]
    s1 = vowel_syllable(0.14, 240, 320, 190, fa, breath=0.08, croak=0.3, rng=rng)
    g1 = np.zeros(int(0.05 * SR))
    s2 = vowel_syllable(0.09, 190, 250, 170, fm, breath=0.15, croak=0.6, rng=rng)
    g2 = np.zeros(int(0.04 * SR))
    s3 = vowel_syllable(0.09, 200, 265, 175, fm, breath=0.15, croak=0.6, rng=rng)
    return np.concatenate([s1, g1, s2, g2, s3])


def make_hurry():
    """叮铃-慌！急促双铃 + 小奶蛙一惊"""
    rng = np.random.default_rng(99)
    t = np.linspace(0, 0.14, int(0.14 * SR), endpoint=False)
    bell = (np.sin(2 * np.pi * 880 * t) + 0.45 * np.sin(2 * np.pi * 1760 * t)) * np.exp(-16 * t)
    g = np.zeros(int(0.03 * SR))
    f_e = [(550, 4.5, 1.0), (1600, 5.5, 0.7), (2600, 7.0, 0.2)]
    eep = vowel_syllable(0.16, 310, 440, 380, f_e, breath=0.15, croak=0.3, rng=rng)
    return np.concatenate([bell * 0.55, g, bell * 0.65, g, eep])


def save_ogg(name, samples):
    peak = np.max(np.abs(samples)) or 1.0
    pcm = np.clip(samples / peak * 0.85, -1.0, 1.0)
    pcm16 = (pcm * 32767).astype(np.int16)
    out_ogg = os.path.join(OUT, f'{name}.ogg')
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as tf:
        wav_path = tf.name
    try:
        with wave.open(wav_path, 'wb') as wf:
            wf.setnchannels(1); wf.setsampwidth(2); wf.setframerate(SR)
            wf.writeframes(pcm16.tobytes())
        subprocess.run(
            ['ffmpeg', '-v', 'error', '-y', '-i', wav_path, '-c:a', 'libopus', '-b:a', '32k', out_ogg],
            check=True,
        )
    finally:
        if os.path.exists(wav_path): os.remove(wav_path)
    print(f'{name}.ogg: {len(samples)/SR:.2f}s, {os.path.getsize(out_ogg)} bytes')


for name, fn in [('laugh', make_laugh), ('happy', make_happy), ('eat', make_eat), ('hurry', make_hurry)]:
    save_ogg(name, fn())
