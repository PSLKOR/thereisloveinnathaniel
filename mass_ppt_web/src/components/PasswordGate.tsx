import React, { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';

interface PasswordGateProps {
  totalPages: number;
  onUnlock: (password: string, rememberDevice: boolean) => Promise<boolean>;
}

export const PasswordGate: React.FC<PasswordGateProps> = ({
  totalPages,
  onUnlock,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = password.trim();
    if (!trimmed) {
      setError('청년회 접속 암호를 입력해 주세요.');
      return;
    }

    setChecking(true);
    setError(null);
    try {
      const ok = await onUnlock(trimmed, rememberDevice);
      if (!ok) {
        setError('암호가 올바르지 않습니다. 청년회 임원진에게 암호를 확인해 주세요.');
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : '암호 검증 중 오류가 발생했습니다.',
      );
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="gate-shell">
      <div className="gate-card">
        <div className="gate-visual">
          <img
            src="./brand/banner-arch.jpg"
            alt="동광성당 나타나엘 청년회"
            className="gate-visual-img"
          />
          <div className="gate-visual-overlay" />
          <div className="gate-visual-caption">
            <div className="gate-kicker">DONGKWANG CATHOLIC YOUTH · JEJU</div>
            <h1 className="gate-heading font-serif">
              동광성당 나타나엘 청년회
            </h1>
            <p className="gate-sub">
              미사 PPT 자동 생성 스튜디오
            </p>
          </div>
        </div>

        <form className="gate-form" onSubmit={handleSubmit}>
          <div className="gate-badge-row">
            <span className="badge badge-ok">
              <ShieldCheck size={12} /> AES-256 암호화 보호
            </span>
            {totalPages > 0 && (
              <span className="badge">
                『나는 주님께 노래하리라』 {totalPages}쪽 기본 탑재
              </span>
            )}
          </div>

          <p className="gate-notice">
            본 페이지는 동광성당 청년회 전례·성가대 내부 봉사자 전용입니다.
            성가 악보 저작권 보호를 위해 암호를 입력해야 입장할 수 있습니다.
          </p>

          <div>
            <label className="field-label" htmlFor="vault-password">
              청년회 접속 암호
            </label>
            <div className="gate-input-wrap">
              <Lock size={15} className="gate-input-icon" />
              <input
                id="vault-password"
                type={showPassword ? 'text' : 'password'}
                className="input gate-input"
                autoFocus
                autoComplete="current-password"
                placeholder="암호를 입력하세요"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
              />
              <button
                type="button"
                className="gate-eye-btn"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? '암호 숨기기' : '암호 보기'}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <label className="gate-remember">
            <input
              type="checkbox"
              checked={rememberDevice}
              onChange={(e) => setRememberDevice(e.target.checked)}
            />
            <span>이 기기(성당 PC 등)에서 로그인 상태 유지</span>
          </label>

          {error && <div className="gate-error">{error}</div>}

          <button
            type="submit"
            className="btn btn-primary gate-submit"
            disabled={checking}
          >
            {checking ? '암호 확인 및 악보 보관함 열기...' : '미사 PPT 스튜디오 입장'}
          </button>

          <div className="gate-footer">
            <a href="../" className="gate-back-link">
              <ArrowLeft size={13} /> 누구나 이용 가능한 「Chant 성가 선곡」으로 돌아가기
            </a>
          </div>
        </form>
      </div>
    </div>
  );
};
