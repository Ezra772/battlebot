export class PostMatchUI {
  constructor({ onRematch, onReturnGarage }) {
    this.modal = document.getElementById('post-match-modal');
    this.reason = document.getElementById('pm-reason');
    this.title = document.getElementById('pm-title');
    this.reward = document.getElementById('pm-reward');
    this.dmgDealt = document.getElementById('pm-dmg-dealt');
    this.dmgTaken = document.getElementById('pm-dmg-taken');
    this.peakJoules = document.getElementById('pm-peak-joules');
    this.peakImpulse = document.getElementById('pm-peak-impulse');
    this.hits = document.getElementById('pm-hits');
    this.duration = document.getElementById('pm-duration');
    this.unlockBox = document.getElementById('pm-unlock-box');

    document.getElementById('btn-pm-rematch').addEventListener('click', () => {
      this.hide();
      onRematch();
    });
    document.getElementById('btn-pm-garage').addEventListener('click', () => {
      this.hide();
      onReturnGarage();
    });
  }

  show(report) {
    this.title.textContent = report.outcome;
    this.title.style.color =
      report.outcome === 'VICTORY'
        ? 'var(--green)'
        : report.outcome === 'DEFEAT'
        ? 'var(--red)'
        : report.outcome === 'PLAYER 1 WINS'
        ? 'var(--amber)'
        : report.outcome === 'PLAYER 2 WINS'
        ? 'var(--cyan)'
        : 'var(--amber)';
    this.reason.textContent = report.reason;
    this.reward.textContent = `+${report.creditsEarned} CR`;

    this.dmgDealt.textContent = `${Math.round(report.playerTelemetry.damageDealt)}`;
    this.dmgTaken.textContent = `${Math.round(report.playerTelemetry.damageTaken)}`;
    this.peakJoules.textContent = `${Math.round(report.playerTelemetry.peakImpactJoules)} J`;
    this.peakImpulse.textContent = `${Math.round(report.playerTelemetry.peakImpulse)} N·s`;
    this.hits.textContent = `${report.playerTelemetry.significantHits}`;
    this.duration.textContent = `${report.duration.toFixed(1)} s`;

    if (report.note) {
      this.unlockBox.classList.remove('hidden');
      this.unlockBox.textContent = report.note;
    } else {
      this.unlockBox.classList.add('hidden');
    }

    this.modal.classList.remove('hidden');
  }

  hide() {
    this.modal.classList.add('hidden');
  }
}
