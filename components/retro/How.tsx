export function How({ onPlay }: { onPlay: () => void }) {
  return (
    <main className="page how">
      <h1>How to play</h1>
      <ol className="rules">
        <li>Watch the sketch. It is a real goal, redrawn from the match.</li>
        <li>Name the scorer. You get five guesses.</li>
        <li>Each miss turns over a clue and costs you a point.</li>
        <li>Get it right and you take a penalty. Swipe to shoot. Scoring adds a point to your rank.</li>
      </ol>
      <div className="twocol">
        <section>
          <h2>Points</h2>
          <ol className="ladder">
            {["First try", "After one clue", "After two clues", "After three clues", "After all four"].map((t, i) => (
              <li key={t}>
                <b>{5 - i}</b>
                {t}
              </li>
            ))}
          </ol>
        </section>
        <section>
          <h2>Reading the sketch</h2>
          <ul className="key">
            <li className="dark">Dark shirts attack</li>
            <li className="light">Red shirts with a white band defend</li>
            <li className="gold">Gold shirt is the goalkeeper</li>
            <li className="line">The bright line follows the ball</li>
          </ul>
        </section>
      </div>
      <button className="kick" onClick={onPlay}>
        Kick off
      </button>
    </main>
  );
}
