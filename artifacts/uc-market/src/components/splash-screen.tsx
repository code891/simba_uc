type SplashScreenProps = {
  leaving: boolean;
};

export function SplashScreen({ leaving }: SplashScreenProps) {
  return (
    <div
      className={`splash-overlay${leaving ? ' is-leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Загружаем магазин SIMBA UC"
      data-testid="splash-screen"
    >
      <div className="splash-card">
        <div className="splash-stage" aria-hidden="true">
          <div className="splash-orbit">
            {Array.from({ length: 4 }, (_, index) => (
              <span className="splash-coin" key={index}>
                <img src={`${import.meta.env.BASE_URL}images/splash-uc-coin.webp`} alt="" />
              </span>
            ))}
          </div>
          <div className="splash-logo">
            <img src={`${import.meta.env.BASE_URL}images/simba-logo.webp`} alt="" />
          </div>
        </div>
        <span className="splash-eyebrow">SIMBA UC · PUBG MOBILE</span>
        <h1>Загружаем UC для вас</h1>
        <p>Готовим каталог к следующему матчу. Пожалуйста, подождите несколько секунд.</p>
        <div className="splash-progress" aria-hidden="true">
          <span />
        </div>
        <span className="splash-caption">Магазин скоро откроется</span>
      </div>
    </div>
  );
}
