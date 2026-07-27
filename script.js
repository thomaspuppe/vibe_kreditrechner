function calculate() {
    const amountInput = document.getElementById('amount');
    const interestInput = document.getElementById('interest');
    const repaymentInput = document.getElementById('repayment');
    const extraInput = document.getElementById('extra');
    const resultDiv = document.getElementById('monthly-rate');

    const amount = parseFloat(amountInput.value);
    const interest = parseFloat(interestInput.value);
    const repayment = parseFloat(repaymentInput.value);
    const extra = parseFloat(extraInput.value) || 0;

    if (isNaN(amount) || isNaN(interest) || isNaN(repayment)) {
        resultDiv.textContent = "--- €";
        document.getElementById('total-amount').textContent = "--- €";
        document.querySelector('#schedule-table tbody').innerHTML = '';
        return;
    }

    // Formula: (Loan Amount * (Interest Rate + Repayment Rate)) / 12
    const yearlyRate = amount * ((interest + repayment) / 100);
    const monthlyRate = yearlyRate / 12;

    resultDiv.textContent = formatCurrency(monthlyRate);

    calculateSchedule(amount, interest, monthlyRate, extra);
}

function renderCssGraph(data) {
    const container = document.getElementById('css-graph');
    container.innerHTML = '';

    // Find max yearly total to scale the bars relative to the highest payment year
    // Usually the first year or a year with extra repayment might be highest?
    // Actually, annuity is constant, but extra repayment makes it higher.
    // We should scale based on the maximum yearly payment found.
    let maxYearlyTotal = 0;
    data.forEach(point => {
        if (point.year > 0) { // Skip year 0 (initial state)
            const total = point.interest + point.repayment;
            if (total > maxYearlyTotal) maxYearlyTotal = total;
        }
    });

    data.forEach((point, index) => {
        if (point.year === 0) return; // Skip initial state for this graph
        if (index === data.length - 1) return; // Skip the last year (often partial) as requested

        const total = point.interest + point.repayment;
        const bar = document.createElement('div');
        bar.className = 'bar';

        // Tooltip text
        const tooltip = `Jahr ${point.year}\nZins: ${formatCurrency(point.interest)}\nTilgung: ${formatCurrency(point.repayment)}`;
        bar.setAttribute('data-tooltip', tooltip);

        // Calculate heights relative to the max yearly total
        // The bar container itself should represent the total height relative to max
        const totalHeightPercent = (total / maxYearlyTotal) * 100;

        // Inner bars
        const interestBar = document.createElement('div');
        interestBar.className = 'bar-part bar-interest';
        // Height relative to the TOTAL of this bar
        const interestHeightPercent = (point.interest / total) * 100;
        interestBar.style.height = `${interestHeightPercent}%`;

        const repaymentBar = document.createElement('div');
        repaymentBar.className = 'bar-part bar-repayment';
        // Height relative to the TOTAL of this bar
        const repaymentHeightPercent = (point.repayment / total) * 100;
        repaymentBar.style.height = `${repaymentHeightPercent}%`;

        // Create a wrapper for the stacked parts to control the overall height of the bar
        const stackWrapper = document.createElement('div');
        stackWrapper.style.height = `${totalHeightPercent}%`;
        stackWrapper.style.width = '100%';
        stackWrapper.style.display = 'flex';
        stackWrapper.style.flexDirection = 'column';

        stackWrapper.appendChild(interestBar);
        stackWrapper.appendChild(repaymentBar);

        bar.appendChild(stackWrapper);
        container.appendChild(bar);
    });
}

function calculateSchedule(initialAmount, interestRate, monthlyRate, annualExtra) {
    const tbody = document.querySelector('#schedule-table tbody');
    tbody.innerHTML = '';

    let currentAmount = initialAmount;
    let totalInterest = 0;
    let totalPaid = 0;
    let year = 1;

    // Data for graphs
    // We now need to store interest and repayment per year
    const scheduleData = [{ year: 0, amount: initialAmount, interest: 0, repayment: 0 }];

    // Yearly accumulators
    let yearInterest = 0;
    let yearRepayment = 0;

    // Safety break to prevent infinite loops if parameters are weird
    let monthCounter = 0;
    const MAX_MONTHS = 1200; // 100 years cap

    while (currentAmount > 0.01 && monthCounter < MAX_MONTHS) {
        // Monthly interest
        const interestPayment = currentAmount * (interestRate / 100 / 12);

        // Monthly repayment part
        let repaymentPayment = monthlyRate - interestPayment;

        // Handle last month
        if (repaymentPayment > currentAmount) {
            repaymentPayment = currentAmount;
        }

        currentAmount -= repaymentPayment;

        yearInterest += interestPayment;
        yearRepayment += repaymentPayment;
        totalInterest += interestPayment;
        totalPaid += (interestPayment + repaymentPayment);

        monthCounter++;

        // End of year logic
        if (monthCounter % 12 === 0) {
            // Apply extra repayment at the end of the year
            if (annualExtra > 0 && currentAmount > 0.01) {
                let extraPayment = annualExtra;
                if (extraPayment > currentAmount) {
                    extraPayment = currentAmount;
                }
                currentAmount -= extraPayment;
                yearRepayment += extraPayment;
                totalPaid += extraPayment;
            }

            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="text-left">${year}</td>
                <td class="text-right">${formatCurrency(currentAmount)}</td>
                <td class="text-right">${formatCurrency(yearInterest)}</td>
                <td class="text-right">${formatCurrency(yearRepayment)}</td>
            `;
            tbody.appendChild(tr);

            scheduleData.push({
                year: year,
                amount: currentAmount,
                interest: yearInterest,
                repayment: yearRepayment
            });

            // Reset yearly accumulators
            yearInterest = 0;
            yearRepayment = 0;
            year++;
        } else if (currentAmount <= 0.01) {
            // Loan paid off mid-year
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td class="text-left">${year}</td>
                <td class="text-right">${formatCurrency(currentAmount)}</td>
                <td class="text-right">${formatCurrency(yearInterest)}</td>
                <td class="text-right">${formatCurrency(yearRepayment)}</td>
            `;
            tbody.appendChild(tr);

            scheduleData.push({
                year: year,
                amount: 0,
                interest: yearInterest,
                repayment: yearRepayment
            });
            break; // Exit loop
        }
    }

    document.getElementById('total-amount').textContent = formatCurrency(totalPaid);

    renderCssGraph(scheduleData);
}

// Kaufnebenkosten (Berlin, hardcoded):
// Makler 3,57% + Notar 1,5% + Grunderwerbsteuer 6% = 11,07%
const KAUFNEBENKOSTEN_SATZ = (3.57 + 1.5 + 6) / 100;

function calculateKreditsumme() {
    const purchase = parseFloat(document.getElementById('purchase').value) || 0;
    const modernization = parseFloat(document.getElementById('modernization').value) || 0;
    const equity = parseFloat(document.getElementById('equity').value) || 0;

    const closingCosts = purchase * KAUFNEBENKOSTEN_SATZ;
    document.getElementById('closing-costs').textContent = formatCurrency(closingCosts);

    const kreditsumme = purchase + closingCosts + modernization - equity;
    document.getElementById('amount').value = Math.round(kreditsumme);

    calculate();
}

function toggleCalcPanel(event) {
    event.preventDefault();

    const link = document.getElementById('toggle-calc');
    const panel = document.getElementById('calc-panel');
    const amountInput = document.getElementById('amount');

    if (panel.hidden) {
        // Aufklappen: Kreditsumme ist nicht manuell editierbar, sondern
        // wird berechnet, sobald Werte eingegeben werden.
        panel.hidden = false;
        link.textContent = '[ schließen ]';
        amountInput.readOnly = true;
    } else {
        // Zuklappen: Eingaben löschen, Kreditsumme bleibt stehen und ist wieder editierbar
        panel.hidden = true;
        link.textContent = '[ berechnen ]';
        amountInput.readOnly = false;
        document.getElementById('purchase').value = '';
        document.getElementById('modernization').value = '';
        document.getElementById('equity').value = '';
        document.getElementById('closing-costs').textContent = formatCurrency(0);
    }
}

function formatCurrency(value) {
    return value.toLocaleString('de-DE', {
        style: 'currency',
        currency: 'EUR',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

// Add event listeners
document.addEventListener('DOMContentLoaded', () => {
    ['amount', 'interest', 'repayment', 'extra'].forEach(id => {
        document.getElementById(id).addEventListener('input', calculate);
    });

    ['purchase', 'modernization', 'equity'].forEach(id => {
        document.getElementById(id).addEventListener('input', calculateKreditsumme);
    });

    document.getElementById('toggle-calc').addEventListener('click', toggleCalcPanel);

    // Initial calculation
    calculate();
});
