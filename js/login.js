// Variable global para rastrear la tabla que consultaremos
let rolSeleccionado = 'clientes'; 

function seleccionarRol(rol) {
    rolSeleccionado = rol;
    
    // Cambiar clases visuales de los botones
    document.getElementById('btn-cliente').classList.toggle('active', rol === 'clientes');
    document.getElementById('btn-admin').classList.toggle('active', rol === 'administradores');
    
    // Limpiar errores previos al cambiar de pestaña
    document.getElementById('error-message').innerText = '';
}

document.getElementById('login-form').addEventListener('submit', async (e) => {
    e.preventDefault(); // Evitar que la página se recargue
    
    const email = document.getElementById('email').value;
    const password = document.getElementById('password').value;
    const errorDiv = document.getElementById('error-message');
    errorDiv.innerText = ''; // Limpiar errores

    // URL dinámica apuntando a tu ambiente local de ORDS en la PDB
    const url = `http://localhost:8080/ords/gestion_hotel/${rolSeleccionado}/`;

    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Error al conectar con el servidor ORDS.');

        const data = await response.json();
        
        // Buscar si existe un registro con el correo y contraseña ingresados
        const usuarioValido = data.items.find(user => 
            user.correo_electronico === email && user.contrasena === password
        );

        if (usuarioValido) {
            // Guardamos los datos del cliente en el navegador para saber quién está logueado
            localStorage.setItem('usuarioLogueado', JSON.stringify(usuarioValido));
            localStorage.setItem('rolUsuario', rolSeleccionado);
            
            if (rolSeleccionado === 'clientes') {
                window.location.href = 'reservas.html';
            } else {
                window.location.href = 'admin.html';
            }
        } else {
            errorDiv.innerText = 'Correo electrónico o contraseña incorrectos.';
        }

    } catch (error) {
        console.error(error);
        errorDiv.innerText = 'Hubo un problema de conexión con la base de datos.';
    }
});