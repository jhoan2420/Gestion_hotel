const BASE_URL = 'http://localhost:8080/ords/gestion_hotel';
let datosCliente = null;

document.addEventListener('DOMContentLoaded', () => {
    datosCliente = JSON.parse(localStorage.getItem('usuarioLogueado'));
    const rol = localStorage.getItem('rolUsuario');

    if (!datosCliente || rol !== 'clientes') {
        window.location.href = 'login.html';
        return;
    }

    document.getElementById('nombre-cliente').innerText = `${datosCliente.nombre} ${datosCliente.apellido}`;
    cargarHabitacionesDisponibles();
});

function cambiarPestana(ventana) {
    document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));

    if (ventana === 'crear') {
        document.getElementById('sec-crear-reserva').classList.add('active');
        document.getElementById('btn-tab-crear').classList.add('active');
        cargarHabitacionesDisponibles();
    } else if (ventana === 'historial') {
        document.getElementById('sec-historial-reserva').classList.add('active');
        document.getElementById('btn-tab-historial').classList.add('active');
        cargarHistorialCliente();
    }
}

// =========================================================================
// GESTIÓN DE HABITACIONES DISPONIBLES
// =========================================================================

async function cargarHabitacionesDisponibles() {
    const contenedor = document.getElementById('contenedor-habitaciones');
    contenedor.innerHTML = '<p style="color: #a0a0b0;">Buscando habitaciones en el inventario...</p>';

    try {
        const response = await fetch(`${BASE_URL}/habitaciones/`);
        if (!response.ok) throw new Error('Error al obtener habitaciones');
        
        const data = await response.json();
        contenedor.innerHTML = '';

        // Filtro estricto: Solo se muestran al cliente si el estado en la BD es 'Disponible'
        const disponibles = data.items.filter(h => h.estado === 'Disponible');

        if (disponibles.length === 0) {
            contenedor.innerHTML = '<p style="color: #ff9f43;">No hay habitaciones disponibles por el momento.</p>';
            return;
        }

        disponibles.forEach(hab => {
            contenedor.innerHTML += `
                <div class="room-card">
                    <h3>Habitación ${hab.id_habitacion}</h3>
                    <p class="room-info"><strong>Tipo:</strong> ${hab.tipo}</p>
                    <p class="room-price">$${hab.precio_por_noche.toFixed(2)} / Noche</p>
                    <button class="btn-reserve" onclick="crearRegistroReserva(${hab.id_habitacion}, ${hab.precio_por_noche}, '${hab.tipo}')">Reservar Ahora</button>
                </div>
            `;
        });
    } catch (error) {
        console.error(error);
        contenedor.innerHTML = '<p style="color: #ff5757;">Error al conectar con el servidor ORDS.</p>';
    }
}

// =========================================================================
// PROCESAR E INSERTAR RESERVA Y ACTUALIZAR HABITACIÓN (SOLUCIÓN PUT)
// =========================================================================

async function crearRegistroReserva(idHabitacion, precioPorNoche, tipoHabitacion) {
    if (!confirm(`¿Confirmar la reservación para la Habitación ${idHabitacion}?`)) return;

    const hoy = new Date();
    const salida = new Date();
    salida.setDate(hoy.getDate() + 3); // Simulación de 3 noches

    const totalCalculado = precioPorNoche;

    // Formato ISO estricto para Oracle TIMESTAMP / DATE
    const fechaEntradaFormateada = hoy.toISOString().split('T')[0] + "T00:00:00Z";
    const fechaSalidaFormateada = salida.toISOString().split('T')[0] + "T00:00:00Z";

    const nuevaReserva = {
        id_cliente: parseInt(datosCliente.id_cliente),
        id_habitacion: parseInt(idHabitacion),
        fecha_entrada: fechaEntradaFormateada,
        fecha_salida: fechaSalidaFormateada,
        total_pago: totalCalculado,
        estado_reserva: 'Confirmada' // Este es el estado que verá el cliente en su historial, aunque en la BD se guardará como 'Reservado'
    };

    try {
        // 1. Insertar la nueva reserva en la tabla RESERVAS
        const responseReserva = await fetch(`${BASE_URL}/reservas/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(nuevaReserva)
        });

        if (responseReserva.ok) {
            
            // 2. CAMBIO CLAVE: Construimos el objeto de actualización con el estado 'Reservado'
            const habitacionActualizada = {
                id_habitacion: parseInt(idHabitacion),
                tipo: tipoHabitacion,
                precio_por_noche: parseFloat(precioPorNoche),
                estado: 'Reservado' // Este es el valor que verá el Administrador
            };
            
            // Usamos PUT apuntando al ID específico en la URL para evitar el Error 400 de ORDS
            const responseHabitacion = await fetch(`${BASE_URL}/habitaciones/${idHabitacion}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(habitacionActualizada)
            });

            if (responseHabitacion.ok) {
                alert('¡Reserva completada con éxito! La habitación ahora está en estado "Reservado".');
            } else {
                const errHab = await responseHabitacion.text();
                console.error('Error al actualizar habitación en ORDS:', errHab);
                alert('La reserva se creó, pero no se pudo cambiar el estado de la habitación. Revisa la consola.');
            }

            // Refrescar la interfaz del cliente (la habitación reservada desaparecerá de su vista)
            cargarHabitacionesDisponibles(); 
        } else {
            const errRes = await responseReserva.text();
            console.error('Error de ORDS en Reserva:', errRes);
            alert('Error del servidor al registrar la reserva.');
        }
    } catch (error) {
        console.error(error);
        alert('Hubo un error de red al procesar la reserva.');
    }
}

// =========================================================================
// CARGAR HISTORIAL DEL CLIENTE
// =========================================================================

async function cargarHistorialCliente() {
    const tbody = document.getElementById('tabla-historial-cliente');
    tbody.innerHTML = '<tr><td colspan="6">Cargando tus reservas...</td></tr>';

    try {
        const response = await fetch(`${BASE_URL}/reservas/`);
        if (!response.ok) throw new Error('Error al obtener el historial');
        
        const data = await response.json();
        tbody.innerHTML = '';

        const misReservas = data.items.filter(res => res.id_cliente === datosCliente.id_cliente);

        if (misReservas.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: #a0a0b0;">No tienes reservas registradas.</td></tr>';
            return;
        }

        misReservas.forEach(res => {
            // Mapeos seguros para evitar $0.00 o undefined en la tabla del historial
            const totalPagoValido = res.total_pago || res.total_precio || res.total || 0.00;
            const estadoValido = res.estado_reserva || res.estado || 'Reservado';

            tbody.innerHTML += `
                <tr>
                    <td><strong>#${res.id_reserva}</strong></td>
                    <td>Habitación ${res.id_habitacion}</td>
                    <td>${new Date(res.fecha_entrada).toLocaleDateString()}</td>
                    <td>${new Date(res.fecha_salida).toLocaleDateString()}</td>
                    <td><strong>$${parseFloat(totalPagoValido).toFixed(2)}</strong></td>
                    <td><span style="color: #3498db; font-weight: 600;">${estadoValido}</span></td>
                </tr>
            `;
        });
    } catch (error) {
        console.error(error);
        tbody.innerHTML = '<tr><td colspan="6" style="color:#ff5757;">Error al cargar el historial.</td></tr>';
    }
}

function cerrarSesionCliente() {
    localStorage.clear();
    window.location.href = 'login.html';
}