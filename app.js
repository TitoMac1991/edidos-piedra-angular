const APPS_SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyXUnbnBb7vMveBz3102b8cFghk0EVczhICbeHfosIZnjkcRUYdcB2SKTIfdykP5ZEB/exec';

document.addEventListener('DOMContentLoaded', () => {
    // State
    let ordersData = [];
    let currentFilter = 'all';

    // DOM Elements
    const tableBody = document.getElementById('table-body');
    const menuGrid = document.getElementById('menu-grid');
    const statTotalEsperado = document.getElementById('stat-total-esperado');
    const statRecaudado = document.getElementById('stat-recaudado');
    const statPendiente = document.getElementById('stat-pendiente');
    const statPersonasPagadas = document.getElementById('stat-personas-pagadas');
    const filterBtns = document.querySelectorAll('.filter-btn');
    const refreshBtn = document.getElementById('refresh-data');
    const loadingOverlay = document.getElementById('loading-overlay');

    // Initialize
    function init() {
        setupEventListeners();
        fetchDataFromSheets();
    }

    // Show/Hide loading
    function showLoading() {
        if (loadingOverlay) loadingOverlay.classList.add('active');
    }

    function hideLoading() {
        if (loadingOverlay) loadingOverlay.classList.remove('active');
    }

    // Fetch data from Google Sheets via Apps Script
    async function fetchDataFromSheets() {
        showLoading();
        try {
            const response = await fetch(APPS_SCRIPT_URL);
            const result = await response.json();

            if (result.status === 'success' && result.data) {
                ordersData = parseSheetData(result.data);
                render();
            } else {
                showError('No se pudieron cargar los datos desde Google Sheets.');
            }
        } catch (error) {
            console.error('Error fetching data:', error);
            showError('Error de conexión. Verifica tu internet e intenta nuevamente.');
        } finally {
            hideLoading();
        }
    }

    // Parse raw sheet data (array of arrays) into structured objects
    function parseSheetData(rawData) {
        // First row is headers
        const headers = rawData[0];
        const dataRows = rawData.slice(1);
        const parsed = [];

        dataRows.forEach((row, index) => {
            const nombre = row[1]; // Column B: Nombre
            if (!nombre || nombre.toString().trim() === '') return; // Skip empty rows

            const deseaComida = row[3]; // Column D: Desea comida ofrecida
            const pedido = row[4] || ''; // Column E: Pedido
            const totalRaw = row[5] || ''; // Column F: Total
            const observaciones = row[6] || ''; // Column G: Observaciones
            const alimento = row[7] || ''; // Column H: Alimento individual
            const precioRaw = row[8]; // Column I: Precio
            const jugoRaw = row[9]; // Column J: Jugo
            const canceladoRaw = row[10] || ''; // Column K: Cancelado

            // Parse total
            let total = 0;
            if (typeof totalRaw === 'number') {
                total = totalRaw;
            } else if (typeof totalRaw === 'string') {
                const cleaned = totalRaw.replace('$', '').replace(',', '.').trim();
                total = parseFloat(cleaned) || 0;
            }

            // Parse jugo
            let jugo = 0;
            if (typeof jugoRaw === 'number') {
                jugo = jugoRaw;
            } else if (typeof jugoRaw === 'string') {
                const cleaned = jugoRaw.replace('$', '').replace(',', '.').trim();
                jugo = parseFloat(cleaned) || 0;
            }

            // Parse cancelado
            const cancelado = canceladoRaw.toString().trim().toLowerCase() === 'si';

            parsed.push({
                id: index + 2, // Row index in sheet (1-indexed, +1 for header)
                nombre: nombre.toString().trim(),
                desea_comida: deseaComida === 'Si' ? 'Si' : 'No',
                pedido: pedido || 'No desea',
                alimento: alimento || '-',
                total: total,
                jugo: jugo,
                cancelado: cancelado,
                observaciones: observaciones
            });
        });

        return parsed;
    }

    // Update payment status in Google Sheets
    async function updatePaymentInSheet(rowIndex, cancelado) {
        try {
            const url = `${APPS_SCRIPT_URL}?action=update&rowIndex=${rowIndex}&cancelado=${cancelado ? 'Si' : ''}`;
            const response = await fetch(url);
            const result = await response.json();
            return result.status === 'success';
        } catch (error) {
            console.error('Error updating sheet:', error);
            return false;
        }
    }

    function setupEventListeners() {
        filterBtns.forEach(btn => {
            btn.addEventListener('click', (e) => {
                filterBtns.forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                currentFilter = e.target.getAttribute('data-filter');
                renderTable();
            });
        });

        if (refreshBtn) {
            refreshBtn.addEventListener('click', () => {
                fetchDataFromSheets();
            });
        }
    }

    async function togglePaymentStatus(id) {
        const orderIndex = ordersData.findIndex(o => o.id === id);
        if (orderIndex === -1) return;

        const newStatus = !ordersData[orderIndex].cancelado;
        
        // Show visual feedback
        const btn = document.querySelector(`[data-id="${id}"]`);
        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Guardando...';
        }

        // Update Google Sheets
        const success = await updatePaymentInSheet(id, newStatus);
        
        if (success) {
            ordersData[orderIndex].cancelado = newStatus;
            render();
            showToast(newStatus ? '✅ Pago registrado exitosamente' : '↩️ Pago desmarcado');
        } else {
            showToast('❌ Error al actualizar. Intenta de nuevo.', true);
            if (btn) {
                btn.disabled = false;
            }
        }
    }

    // Toast notification
    function showToast(message, isError = false) {
        const existing = document.querySelector('.toast');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.className = `toast ${isError ? 'toast-error' : 'toast-success'}`;
        toast.textContent = message;
        document.body.appendChild(toast);

        requestAnimationFrame(() => toast.classList.add('show'));

        setTimeout(() => {
            toast.classList.remove('show');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    function showError(message) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="5" style="text-align:center; padding: 3rem; color: var(--accent-red);">
                    <i class="fa-solid fa-triangle-exclamation" style="font-size: 2rem; margin-bottom: 1rem; display: block;"></i>
                    ${message}
                    <br><br>
                    <button class="btn-action btn-mark-paid" onclick="location.reload()">
                        <i class="fa-solid fa-rotate-right"></i> Reintentar
                    </button>
                </td>
            </tr>
        `;
    }

    // Format currency
    const formatMoney = (amount) => {
        return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(amount);
    };

    function render() {
        updateStats();
        renderMenuSummary();
        renderTable();
    }

    function updateStats() {
        let totalEsperado = 0;
        let totalRecaudado = 0;
        let countPagadas = 0;
        let totalPersonasValidas = 0;

        ordersData.forEach(order => {
            if (order.desea_comida === 'Si') {
                totalPersonasValidas++;
                totalEsperado += order.total;
                if (order.cancelado) {
                    totalRecaudado += order.total;
                    countPagadas++;
                }
            }
        });

        const totalPendiente = totalEsperado - totalRecaudado;

        animateValue(statTotalEsperado, formatMoney(totalEsperado));
        animateValue(statRecaudado, formatMoney(totalRecaudado));
        animateValue(statPendiente, formatMoney(totalPendiente));
        statPersonasPagadas.textContent = `${countPagadas} / ${totalPersonasValidas}`;
    }

    function animateValue(el, newValue) {
        el.style.transform = 'scale(1.1)';
        el.textContent = newValue;
        setTimeout(() => { el.style.transform = 'scale(1)'; }, 200);
    }

    function renderMenuSummary() {
        const menuCounts = {};
        let totalJugos = 0;

        ordersData.forEach(order => {
            if (order.desea_comida === 'Si') {
                const dish = order.alimento;
                if (dish && dish !== '-') {
                    menuCounts[dish] = (menuCounts[dish] || 0) + 1;
                }
                if (order.jugo > 0) {
                    totalJugos++;
                }
            }
        });

        // Menu icons mapping
        const icons = {
            'Bollo de Pescado': '🐟',
            'Bollo de Camarón': '🦐',
            'Tonga de Chancho': '🐷',
            'Tonga de Pollo': '🍗',
            'Sándwich de Pollo': '🥪',
        };

        let html = '';
        for (const [dish, count] of Object.entries(menuCounts)) {
            const icon = icons[dish] || '🍽️';
            html += `
                <div class="menu-item-card">
                    <span class="menu-item-name">${icon} ${dish}</span>
                    <span class="menu-item-count">${count}</span>
                </div>
            `;
        }
        
        if (totalJugos > 0) {
            html += `
                <div class="menu-item-card" style="border-color: rgba(59, 130, 246, 0.3);">
                    <span class="menu-item-name" style="color: var(--accent-blue);">🥤 Jugos</span>
                    <span class="menu-item-count" style="background: rgba(59, 130, 246, 0.2); color: var(--accent-blue);">${totalJugos}</span>
                </div>
            `;
        }

        menuGrid.innerHTML = html;
    }

    function renderTable() {
        tableBody.innerHTML = '';

        const filteredData = ordersData.filter(order => {
            if (order.desea_comida !== 'Si') return false;
            if (currentFilter === 'pending') return !order.cancelado;
            if (currentFilter === 'paid') return order.cancelado;
            return true;
        });

        if (filteredData.length === 0) {
            tableBody.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align:center; padding: 3rem; color: var(--text-secondary);">
                        <i class="fa-solid fa-inbox" style="font-size: 2rem; margin-bottom: 1rem; display: block;"></i>
                        No hay registros para este filtro.
                    </td>
                </tr>
            `;
            return;
        }

        filteredData.forEach((order, idx) => {
            const tr = document.createElement('tr');
            tr.style.animationDelay = `${idx * 0.03}s`;
            tr.classList.add('fade-in-row');
            
            const statusHtml = order.cancelado 
                ? `<span class="status-badge status-paid"><i class="fa-solid fa-check-circle"></i> Pagado</span>`
                : `<span class="status-badge status-pending"><i class="fa-solid fa-clock"></i> Pendiente</span>`;
                
            const actionBtn = order.cancelado
                ? `<button class="btn-action btn-mark-unpaid" data-id="${order.id}"><i class="fa-solid fa-xmark"></i> Desmarcar</button>`
                : `<button class="btn-action btn-mark-paid" data-id="${order.id}"><i class="fa-solid fa-check"></i> Pagado</button>`;

            tr.innerHTML = `
                <td>
                    <div class="person-name">${order.nombre}</div>
                    ${order.observaciones ? `<div class="person-obs"><i class="fa-solid fa-comment-dots"></i> ${order.observaciones}</div>` : ''}
                </td>
                <td>
                    <div class="order-details">${order.pedido}</div>
                </td>
                <td>
                    <div class="total-amount">${formatMoney(order.total)}</div>
                </td>
                <td>${statusHtml}</td>
                <td>${actionBtn}</td>
            `;

            tableBody.appendChild(tr);
        });

        // Add event listeners to buttons
        document.querySelectorAll('.btn-action').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = parseInt(e.currentTarget.getAttribute('data-id'));
                togglePaymentStatus(id);
            });
        });
    }

    // Start App
    init();
});
