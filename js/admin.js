const BASE_URL = 'http://localhost:8080/ords/gestion_hotel';
let listaClientesGlobal = []; 

document.addEventListener('DOMContentLoaded', () => {
    
    const admin = JSON.parse(localStorage.getItem('usuarioLogueado'));
    const rol = localStorage.getItem('rolUsuario');

    if (!admin || rol !== 'administradores') {
        window.location.href = 'login.html';
        return;
    }

    // Mostrar el nombre real del administrador logueado
    document.getElementById('nombre-admin').innerText = admin.nombre_completo;

    // Cargar los datos de la pestaña inicial (Habitaciones)
    cargarHabitaciones();

    // Escuchar eventos de los formularios principales
    document.getElementById('form-habitacion').addEventListener('submit', agregarHabitacion);
    document.getElementById('form-editar-cliente').addEventListener('submit', guardarCambiosCliente);
    document.getElementById('form-agregar-cliente').addEventListener('submit', guardarNuevoCliente);
});

function cambiarVentana(seccion) {
    // Ocultar todas las secciones y limpiar la clase activa de los botones del menú
    document.querySelectorAll('.view-section').forEach(sec => sec.classList.remove('active'));
    document.querySelectorAll('.menu-btn').forEach(btn => btn.classList.remove('active'));

    // Capturar el botón que disparó el evento para activarlo de forma dinámica
    if (window.event && window.event.target) {
        window.event.target.classList.add('active');
    }

    // Activar la sección correspondiente y cargar sus datos desde ORDS
    if (seccion === 'habitaciones') {
        document.getElementById('sec-habitaciones').classList.add('active');
        document.getElementById('titulo-panel').innerText = 'Gestión de Habitaciones';
        cargarHabitaciones();
    } else if (seccion === 'reservas') {
        document.getElementById('sec-reservas').classList.add('active');
        document.getElementById('titulo-panel').innerText = 'Control de Reservaciones';
        cargarReservas();
    } else if (seccion === 'clientes') {
        document.getElementById('sec-clientes').classList.add('active');
        document.getElementById('titulo-panel').innerText = 'Administración de Clientes';
        cargarClientes();
    } else if (seccion === 'facturas') {
        document.getElementById('sec-facturas').classList.add('active');
        document.getElementById('titulo-panel').innerText = 'Historial de Facturas y Pagos';
        cargarFacturas();
    }
}

// =========================================================================
// 🛏️ MÓDULO 1: GESTIÓN DE HABITACIONES (GET, POST, DELETE)
// =========================================================================

async function cargarHabitaciones() {
    const tbody = document.getElementById('tabla-habitaciones');
    tbody.innerHTML = '<tr><td colspan="5">Cargando inventario...</td></tr>';

    try {
        const response = await fetch(`${BASE_URL}/habitaciones/`);
        const data = await response.json();
        tbody.innerHTML = '';

        if (!data.items || data.items.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5">No hay habitaciones registradas.</td></tr>';
            return;
        }

        data.items.forEach(hab => {
            // Determinar color de etiqueta según el estado de la habitación
            let colorEstado = '#1abc9c'; // Disponible
            if (hab.estado === 'Mantenimiento' || hab.ESTADO === 'Mantenimiento') colorEstado = '#ff9f43';
            if (hab.estado === 'Reservado' || hab.ESTADO === 'Reservado' || hab.estado === 'Ocupada' || hab.ESTADO === 'Ocupada') colorEstado = '#3498db';

            const idHab = hab.id_habitacion || hab.ID_HABITACION;
            const tipoHab = hab.tipo || hab.TIPO;
            const precioHab = hab.precio_por_noche || hab.PRECIO_POR_NOCHE;
            const estadoHab = hab.estado || hab.ESTADO;

            tbody.innerHTML += `
                <tr>
                    <td><strong>${idHab}</strong></td>
                    <td>${tipoHab}</td>
                    <td>$${parseFloat(precioHab).toFixed(2)}</td>
                    <td>
                        <span style="color: ${colorEstado}; font-weight: 600;">
                            ${estadoHab}
                        </span>
                    </td>
                    <td>
                        <button class="btn-delete" onclick="eliminarHabitacion(${idHab})">Eliminar</button>
                    </td>
                </tr>
            `;
        });
    } catch (error) {
        console.error(error);
        tbody.innerHTML = '<tr><td colspan="5" style="color:#ff5757;">Error al conectar con ORDS (Habitaciones).</td></tr>';
    }
}

async function agregarHabitacion(e) {
    e.preventDefault();

    const id = document.getElementById('hab-id').value;
    const tipo = document.getElementById('hab-tipo').value;
    const precio = parseFloat(document.getElementById('hab-precio').value);
    const estado = document.getElementById('hab-estado').value;

    const nuevaHabitacion = {
        id_habitacion: parseInt(id),
        tipo: tipo,
        precio_por_noche: precio,
        estado: estado
    };

    try {
        const response = await fetch(`${BASE_URL}/habitaciones/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(nuevaHabitacion)
        });

        if (response.ok) {
            alert('¡Habitación guardada con éxito en Oracle!');
            document.getElementById('form-habitacion').reset();
            cargarHabitaciones(); 
        } else {
            alert('Error al guardar. Verifica si el número de habitación ya existe.');
        }
    } catch (error) {
        console.error(error);
        alert('Hubo un problema de conexión al insertar la habitación.');
    }
}

async function eliminarHabitacion(id) {
    if (!confirm(`¿Estás seguro de que deseas eliminar permanentemente la habitación ${id}?`)) return;

    try {
        const response = await fetch(`${BASE_URL}/habitaciones/${id}`, {
            method: 'DELETE'
        });

        if (response.ok) {
            alert('Habitación eliminada correctamente.');
            cargarHabitaciones();
        } else {
            alert('No se pudo eliminar. Asegúrate de que la habitación no tenga reservas asociadas.');
        }
    } catch (error) {
        console.error(error);
        alert('Error de conexión al intentar borrar la habitación.');
    }
}

// =========================================================================
// 📅 MÓDULO 2: CONTROL DE RESERVAS (MODIFICADO CON ACCIÓN DE LIBERAR)
// =========================================================================
async function cargarFacturas() {
    const tbody = document.getElementById('tabla-facturas-body');
    if (!tbody) return;

    // Mensaje de carga inicial (mapeado a las 6 columnas de la tabla de facturas)
    tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: #a0a0b0; padding: 2rem;">Buscando historial de facturación...</td></tr>';

    try {
        // Petición GET al endpoint de facturas y pagos
        const response = await fetch(`${BASE_URL}/facturas_pagos/`);
        const data = await response.json();
        tbody.innerHTML = '';

        // Verificar si la respuesta contiene elementos
        if (!data.items || data.items.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: #a0a0b0; padding: 2rem;">No hay ningún registro de facturación todavía.</td></tr>';
            return;
        }

        // Recorrer e inyectar cada registro en la tabla
        data.items.forEach(factura => {
            // Normalización de mayúsculas/minúsculas segura para ORDS
            const idPago = factura.id_pago || factura.ID_PAGO;
            const idCliente = factura.id_cliente || factura.ID_CLIENTE;
            const fPago = factura.fecha_pago || factura.FECHA_PAGO;
            const metodo = factura.metodo_pago || factura.METODO_PAGO || 'Efectivo';
            const monto = factura.monto || factura.MONTO || 0.00;

            // Formatear la fecha de pago de manera segura
            let fechaFormateada = 'N/A';
            if (fPago) {
                // Si la fecha viene con texto o formatos extraños de Oracle, se limpia o se parsea nativamente
                const fechaParseada = new Date(fPago);
                fechaFormateada = isNaN(fechaParseada) ? fPago : fechaParseada.toLocaleDateString();
            }

            tbody.innerHTML += `
                <tr>
                    <td style="font-weight: bold; color: #1abc9c;">#${idPago}</td>
                    <td>Doc: ${idCliente}</td>
                    <td style="color: #a0a0b0;">${fechaFormateada}</td>
                    <td><span style="background-color: #2a2a32; padding: 4px 8px; border-radius: 4px; font-size: 0.9rem;">${metodo}</span></td>
                    <td><strong style="color: #2ed573;">$${parseFloat(monto).toFixed(2)}</strong></td>
                </tr>
            `;
        });

    } catch (error) {
        console.error("Error en cargarFacturas:", error);
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: #ff5757; padding: 2rem;">Error al cargar los pagos desde la base de datos.</td></tr>';
    }
}

async function cargarReservas() {
    const tbody = document.getElementById('tabla-reservas');
    // Actualizado el colspan a 8 para incluir la nueva columna de acciones
    tbody.innerHTML = '<tr><td colspan="8">Buscando historial de estancias...</td></tr>';

    try {
        const response = await fetch(`${BASE_URL}/reservas/`);
        const data = await response.json();
        tbody.innerHTML = '';

        if (!data.items || data.items.length === 0) {
            tbody.innerHTML = '<tr><td colspan="8">No hay ninguna reservación registrada todavía.</td></tr>';
            return;
        }

        data.items.forEach(res => {
            // Normalización de mayúsculas/minúsculas segura para ORDS
            const idReserva = res.id_reserva || res.ID_RESERVA;
            const idCliente = res.id_cliente || res.ID_CLIENTE;
            const idHabitacion = res.id_habitacion || res.ID_HABITACION;
            const fEntrada = res.fecha_entrada || res.FECHA_ENTRADA;
            const fSalida = res.fecha_salida || res.FECHA_SALIDA;
            const totalPagoValido = res.total_pago || res.TOTAL_PAGO || res.total_precio || 0.00;
            const estadoValido = res.estado_reserva || res.ESTADO_RESERVA || res.estado || 'Confirmada';

            // El botón de liberar sólo aparece si el estado actual es activo
            let botonAccion = '';
            if (estadoValido.toLowerCase() === 'reservado' || estadoValido.toLowerCase() === 'confirmada') {
                botonAccion = `
                    <button class="btn-liberar" 
                            style="background-color: #ff9f43; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer; font-weight: bold;"
                            onclick="liberarHabitacionDeEstancia(${idReserva}, ${idHabitacion}, ${totalPagoValido})">
                        Liberar Habitación
                    </button>`;
            } else {
                botonAccion = `<span style="color: #2ed573; font-weight: bold;">✔ Disponible / Finalizada</span>`;
            }

            tbody.innerHTML += `
                <tr>
                    <td>#${idReserva}</td>
                    <td>Doc: ${idCliente}</td>
                    <td>Hab. ${idHabitacion}</td>
                    <td>${new Date(fEntrada).toLocaleDateString()}</td>
                    <td>${new Date(fSalida).toLocaleDateString()}</td>
                    <td><strong>$${parseFloat(totalPagoValido).toFixed(2)}</strong></td>
                    <td><span style="color: #3498db; font-weight: 600;">${estadoValido}</span></td>
                    <td>${botonAccion}</td>
                </tr>
            `;
        });
    } catch (error) {
        console.error(error);
        tbody.innerHTML = '<tr><td colspan="8" style="color:#ff5757;">Error al cargar las reservas desde la base de datos.</td></tr>';
    }
}

// Nueva función para liberar la habitación y actualizar la reserva en Oracle sin romper las restricciones
async function liberarHabitacionDeEstancia(idReserva, idHabitacion, montoTotal) {
    if (!confirm(`¿Está seguro de que desea finalizar la estancia de la habitación ${idHabitacion} y pasarla a Disponible?`)) return;
    
    try {
        // 1. Obtener los datos actuales de la habitación para evitar errores ORA-01407 (TIPO NULL)
        const responseHab = await fetch(`${BASE_URL}/habitaciones/${idHabitacion}`);
        if (!responseHab.ok) throw new Error('No se pudo verificar la información actual de la habitación.');
        
        const habData = await responseHab.json();
        const tipoHab = habData.tipo || habData.TIPO;
        const precioHab = habData.precio_por_noche || habData.PRECIO_POR_NOCHE;

        // 2. Modificar el estado de la habitación a 'Disponible' usando PUT
        const habitacionLiberada = {
            id_habitacion: parseInt(idHabitacion),
            tipo: tipoHab,
            precio_por_noche: parseFloat(precioHab),
            estado: 'Disponible'
        };

        const updateHabResponse = await fetch(`${BASE_URL}/habitaciones/${idHabitacion}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(habitacionLiberada)
        });

        if (!updateHabResponse.ok) {
            const errText = await updateHabResponse.text();
            throw new Error('Error al actualizar el estado de la habitación en ORDS: ' + errText);
        }

        // 3. Obtener datos de la reserva para actualizar su estado y generar la factura
        let idCliente = null;
        let fechaSalida = null;

        try {
            const responseRes = await fetch(`${BASE_URL}/reservas/${idReserva}`);
            if (!responseRes.ok) throw new Error('No se pudo obtener la información de la reserva.');

            const resData = await responseRes.json();
            idCliente = resData.id_cliente || resData.ID_CLIENTE;
            const fEntrada = resData.fecha_entrada || resData.FECHA_ENTRADA;
            fechaSalida = resData.fecha_salida || resData.FECHA_SALIDA;

            // 4. Modificar el estado de la reserva a 'Finalizada' usando PUT
            const reservaUpdate = {
                id_reserva: parseInt(idReserva),
                id_cliente: parseInt(idCliente),
                id_habitacion: parseInt(idHabitacion),
                fecha_entrada: fEntrada,
                fecha_salida: fechaSalida,
                total_pago: parseFloat(montoTotal),
                estado_reserva: 'Finalizada'
            };

            const updateResResponse = await fetch(`${BASE_URL}/reservas/${idReserva}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(reservaUpdate)
            });

            if (!updateResResponse.ok) {
                console.warn('La habitación se liberó, pero no se pudo actualizar el estado de la reserva.');
            }

        } catch (resError) {
            console.error('Error al procesar la actualización de la reserva:', resError);
            throw new Error('No se pudo completar el flujo debido a un fallo en el procesamiento de la reserva.');
        }

        // 5. Inserción del registro en la tabla FACTURAS_PAGOS mediante POST
        try {
            // Nota: Verifica si tu manejador ORDS requiere las propiedades en MAYÚSCULAS o minúsculas. 
            // Se estructuran aquí en minúsculas estándar que mapea automáticamente en la mayoría de colecciones REST de ORDS.
            const facturaPayload = {
                monto: parseFloat(montoTotal),
                fecha_pago: fechaSalida, 
                metodo_pago: 'Efectivo',
                id_cliente: parseInt(idCliente),
                id_reserva: parseInt(idReserva)
            };

            const responseFactura = await fetch(`${BASE_URL}/facturas_pagos/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(facturaPayload)
            });

            if (!responseFactura.ok) {
                const facturaErrText = await responseFactura.text();
                throw new Error(facturaErrText);
            }
            console.log('Factura generada y registrada con éxito en la base de datos.');

        } catch (facturaError) {
            console.error('Error al insertar la factura:', facturaError);
            alert('La habitación y reserva se procesaron, pero la factura no pudo ser insertada. Revisa las restricciones de integridad de datos en el servidor.');
        }

        alert(`¡Habitación ${idHabitacion} liberada exitosamente y factura generada!`);
        
        // Recargar la interfaz de usuario de forma inmediata
        if (typeof cargarReservas === 'function') {
            cargarReservas();
        }

    } catch (error) {
        console.error(error);
        alert('Hubo un fallo durante el proceso de liberación: ' + error.message);
    }
}

// =========================================================================
// 👥 MÓDULO 3: ADMINISTRACIÓN DE CLIENTES (GET, POST UPDATE, DELETE)
// =========================================================================

async function cargarClientes() {
    const tbody = document.getElementById('tabla-clientes');
    tbody.innerHTML = '<tr><td colspan="5">Cargando base de huéspedes...</td></tr>';

    try {
        const response = await fetch(`${BASE_URL}/clientes/`);
        const data = await response.json();
        tbody.innerHTML = '';

        listaClientesGlobal = data.items; 

        if (!data.items || data.items.length === 0) {
            tbody.innerHTML = '<tr><td colspan="5">No hay clientes registrados en el sistema.</td></tr>';
            return;
        }

        data.items.forEach(cli => {
            tbody.innerHTML += `
                <tr>
                    <td>${cli.documento_identidad}</td>
                    <td><strong>${cli.nombre} ${cli.apellido}</strong></td>
                    <td>${cli.telefono || 'N/A'}</td>
                    <td>${cli.correo_electronico}</td>
                    <td>
                        <button class="btn-submit" style="padding: 0.4rem 0.8rem; font-size: 0.85rem; background-color: #3498db;" onclick="abrirModalEditarCliente(${cli.id_cliente})">Modificar</button>
                        <button class="btn-delete" onclick="eliminarCliente(${cli.id_cliente}, '${cli.nombre} ${cli.apellido}')">Eliminar</button>
                    </td>
                </tr>
            `;
        });
    } catch (error) {
        console.error(error);
        tbody.innerHTML = '<tr><td colspan="5" style="color:#ff5757;">Error al cargar la lista de clientes.</td></tr>';
    }
}

function abrirModalEditarCliente(idCliente) {
    const cliente = listaClientesGlobal.find(c => c.id_cliente === idCliente);
    
    if (cliente) {
        document.getElementById('edit-cli-id').value = cliente.id_cliente;
        document.getElementById('edit-cli-doc').value = cliente.documento_identidad;
        document.getElementById('edit-cli-nombre').value = cliente.nombre;
        document.getElementById('edit-cli-apellido').value = cliente.apellido;
        document.getElementById('edit-cli-telefono').value = cliente.telefono || '';
        document.getElementById('edit-cli-correo').value = cliente.correo_electronico;
        document.getElementById('edit-cli-contrasena').value = cliente.contrasena;

        document.getElementById('modal-editar-cliente').style.display = 'flex';
    }
}

function cerrarModalCliente() {
    document.getElementById('modal-editar-cliente').style.display = 'none';
}

async function guardarCambiosCliente(e) {
    e.preventDefault();

    const idCliente = document.getElementById('edit-cli-id').value;
    
    const clienteActualizado = {
        id_cliente: parseInt(idCliente),
        documento_identidad: document.getElementById('edit-cli-doc').value,
        nombre: document.getElementById('edit-cli-nombre').value,
        apellido: document.getElementById('edit-cli-apellido').value,
        telefono: document.getElementById('edit-cli-telefono').value,
        correo_electronico: document.getElementById('edit-cli-correo').value,
        contrasena: document.getElementById('edit-cli-contrasena').value
    };

    try {
        const response = await fetch(`${BASE_URL}/clientes/`, {
            method: 'POST', 
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(clienteActualizado)
        });

        if (response.ok) {
            alert('¡Datos del huésped actualizados con éxito!');
            cerrarModalCliente();
            cargarClientes(); 
        } else {
            alert('Error al intentar guardar los cambios en el servidor.');
        }
    } catch (error) {
        console.error(error);
        alert('Problema de conexión al actualizar el registro.');
    }
}

function abrirModalAgregarCliente() {
    document.getElementById('form-agregar-cliente').reset();
    document.getElementById('modal-agregar-cliente').style.display = 'flex';
}

function cerrarModalAgregarCliente() {
    document.getElementById('modal-agregar-cliente').style.display = 'none';
}

async function guardarNuevoCliente(e) {
    e.preventDefault();

    const nuevoCliente = {
        documento_identidad: document.getElementById('add-cli-doc').value,
        nombre: document.getElementById('add-cli-nombre').value,
        apellido: document.getElementById('add-cli-apellido').value,
        telefono: document.getElementById('add-cli-telefono').value,
        correo_electronico: document.getElementById('add-cli-correo').value,
        contrasena: document.getElementById('add-cli-contrasena').value
    };

    try {
        const response = await fetch(`${BASE_URL}/clientes/`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(nuevoCliente)
        });

        if (response.ok) {
            alert('¡Nuevo cliente registrado exitosamente en la base de datos!');
            cerrarModalAgregarCliente();
            cargarClientes(); 
        } else {
            alert('Error al registrar. Asegúrate de que la cédula o el correo no estén repetidos.');
        }
    } catch (error) {
        console.error(error);
        alert('Hubo un error de conexión con el servidor ORDS al intentar registrar.');
    }
}

async function eliminarCliente(idCliente, nombreCompleto) {
    if (!confirm(`¿Estás completamente seguro de que deseas eliminar de forma permanente a "${nombreCompleto}"?`)) return;

    try {
        const response = await fetch(`${BASE_URL}/clientes/${idCliente}`, {
            method: 'DELETE'
        });

        if (response.ok) {
            alert('El cliente ha sido borrado exitosamente.');
            cargarClientes(); 
        } else {
            alert('No se pudo eliminar al cliente. Comprueba si posee reservaciones vigentes del hotel.');
        }
    } catch (error) {
        console.error(error);
        alert('Error de red al intentar procesar la eliminación.');
    }
}


// =========================================================================
// 🚪 SALIDA DE SESIÓN
// =========================================================================
function cerrarSesionAdmin() {
    localStorage.clear();
    window.location.href = 'login.html';
}